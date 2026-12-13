// lancé par le test « local » de NeoDex : le menu (ses onglets), puis un bot joue une descente en temps réel avec Néréa (salle, bénédiction, portes),
// une salle avec les ennemis des étages profonds, la Crypte, la Reine de bronze, l'Archonte d'or, puis les trois boss finaux (le Cœur, l'Astre, le Néant) ;
// captures (NEO_SHOTS=dossier). Vérifie aussi : pas d'erreur dans la page, les motifs des boss finaux, le Néant peut être vaincu (la descente est gagnée).
module.exports = async ({ pj, sleep, shot }) => {
  // la page du jeu se recharge parfois juste après l'ouverture dans NeoDex : un appel coupé est réessayé (5 fois, une seconde d'écart)
  const pj0 = pj; pj = async c => { for (let i = 0; ; i++) { try { return await pj0(c); } catch (e) { if (i >= 4) throw e instanceof Error ? e : new Error('appel à la page : ' + String(e)); await sleep(1000); } } };
  const RU = code => pj(`(async () => { const R = document.getElementById('ruCv').__ru; ${code} })()`);
  const st = () => pj(`JSON.stringify(document.getElementById('ruCv').__state())`).then(JSON.parse);
  const waitFor = async (cond, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const s = await st(); if (cond(s)) return s; await sleep(60); } return st(); };
  const page = async p => { const ok = await pj(`(() => { const t = document.querySelector('.ruTab[data-p="${p}"]'); t?.focus(); return !!t; })()`); if (!ok) throw new Error('onglet absent : ' + p + ' ' + await pj(`document.body.innerHTML.slice(0, 300)`)); await sleep(600); };
  const count = code => RU(`return ${code};`);
  const exitTo = (kind, floor, room) => RU(`const S = R.S; if (S.run.choice) R.pickBless(0); S.run.floor = ${floor}; S.run.room = ${room}; S.room.doors = [{ kind: '${kind}', reward: ['diable', 'ange', 'boutique', 'defi', 'maudite', 'secrete'].includes('${kind}') ? '${kind}' : 'ilyra', slot: 1, x: 0, z: -10 }]; S.room.exit = 0; S.room.phase = 'exit'; S.ev.push({ t: 'exit' }); return 0;`);
  const portrait = async (type, d, h, name) => {
    await RU(`const F = R.S.foes.find(f => f.type === '${type}'); if (F) { const a = F.face; R.look([F.x + Math.sin(a) * ${d} + Math.cos(a) * ${d * 0.4}, ${h}, F.z + Math.cos(a) * ${d} - Math.sin(a) * ${d * 0.4}], [F.x, ${h * 0.55}, F.z]); } return 0;`);
    await sleep(400); await shot(name);
  };
  // le jeu se monte parfois après le premier appel : attendre sa toile (jusqu'à 30 s)
  for (let i = 0; i < 150 && !(await pj(`!!document.getElementById('ruCv')?.__ru`).catch(() => false)); i++) await sleep(200);
  await pj(`window.__e = []; addEventListener('error', e => __e.push(e.message)); navigator.getGamepads = () => []; 0`);   // une manette branchée sur le PC ne doit pas jouer à la place du test
  // un joueur qui a déjà bien avancé : le menu montre toutes ses pages remplies
  await RU(`Object.assign(R.prog(), { dust: 2400, titan: 9, runs: 14, wins: 1, kills: 830, deepest: 39, bestTime: 1650, fv: { glaive: 2 }, fvSel: 2, weapons: { glaive: true, lance: true }, eveil: { glaive: 2 }, hero: 'nerea', heroWins: { ilias: 1 },
    seen: { sentinelle: 120, lanceur: 90, furie: 60, gardien: 40, oracle: 33, colosse: 12, spectre: 30, porteur: 22, gardienne: 4, veilleur: 2, archonte: 1, coeur: 1 }, bosses: { gardienne: 4, veilleur: 2, reine: 1, archonte: 1, coeur: 1 }, bseen: { ily_frappe: 1, mor_frappe: 1, aur_frappe: 1, keo_zephyr: 1 } }); R.toAtelier(); return 0;`);
  // 0.10 : plus de pages Héros, Armurerie, Atelier, Ferveur, Codex : on marche dans le sanctuaire jusqu'à chaque station
  const walk = (deg, r) => RU(`const x = Math.sin(${deg} * Math.PI / 180) * ${r}, z = Math.cos(${deg} * Math.PI / 180) * ${r}; for (let i = 0; i < 900; i++) { const H = R.S.hero, dx = x - H.x, dz = z - H.z, d = Math.hypot(dx, dz); if (d < 0.25) break; R.step(1, { mx: dx / d, mz: dz / d }); } return 0;`);
  const tip = () => pj(`document.getElementById('ruHubTip').hidden ? '' : document.getElementById('ruHubTipN').textContent`);
  await sleep(2500); await shot('0a-sanctuaire');
  if (!(await count('R.S && R.S.hub ? 1 : 0'))) throw new Error('pas de sanctuaire');
  const tips = [];
  for (const [deg, r, name] of [[226 + 120 / 12 * 2, 9.2, '0b-heros'], [133, 6.3, '0c-armurerie'], [90, 8.8, '0e-ferveur'], [98, 5.8, '0e-moires'], [40, 8.7, '0d-atelier']]) { await walk(deg, r); await sleep(500); tips.push(await tip()); await shot(name); }
  if (tips.some(t => !t)) throw new Error('station sans fiche dans le sanctuaire : ' + JSON.stringify(tips));
  await walk(0, 8.8); await RU('R.step(1, { act: true }); return 0;'); await sleep(700); await shot('0f-codex');
  if (!(await pj(`!document.getElementById('ruBook').hidden`))) throw new Error('le livre du Codex ne s\'ouvre pas');
  await pj(`document.getElementById('ruBookX').click(); 0`); await RU('R.toTitle(); return 0;'); await sleep(600);
  await pj(`document.querySelector('.ruView').classList.add('ruPad'); 0`); await page('reglages'); await shot('0g-reglages-manette');
  await page('jouer'); await shot('0h-jouer-manette'); await pj(`document.querySelector('.ruView').classList.remove('ruPad'); 0`);
  await RU(`R.bot = S => {
    const H = S.hero, len = Math.hypot, I = {}, go = (x, z) => { const d = len(x - H.x, z - H.z) || 1; I.mx = (x - H.x) / d; I.mz = (z - H.z) / d; };
    if (H.hp < S.run.maxHp * 0.6) H.hp = S.run.maxHp; if ((S.run.revive || 0) < 3) S.run.revive = 3;   // le bot ne doit pas mourir pendant les captures
    if (S.room.phase === 'reward' && S.room.orb) { go(S.room.orb.x, S.room.orb.z); return I; }
    if (S.room.phase === 'doors') { const D = S.room.doors[0]; go(D.x, D.z); return I; }
    const L = S.foes.filter(F => F.hp > 0 && F.st !== 'spawn'); if (!L.length) return I;
    const T = L.reduce((a, b) => len(a.x - H.x, a.z - H.z) < len(b.x - H.x, b.z - H.z) ? a : b), dx = T.x - H.x, dz = T.z - H.z, d = len(dx, dz) || 1;
    I.ax = dx; I.az = dz;
    if (d > 2.2 + T.r0) { I.mx = dx / d; I.mz = dz / d; } else I.atk = S.f % 10 === 0;
    for (const F of L) if (F.st === 'tele' && F.t > F.tdur - 8 && len(F.x - H.x, F.z - H.z) < 6) { if (S.f % 2) I.parry = true; else { I.dodge = true; I.mx = -(F.x - H.x); I.mz = -(F.z - H.z); } }
    for (const P of S.projs) if (P.owner === 'foe' && len(P.x - H.x, P.z - H.z) < 2.6) I.parry = true;
    if (S.f % 240 === 120 || S.forceSpc && S.f % 30 === 0) I.spc = true;
    return I; }; R.newRun(7, { weapon: 'dagues', hero: 'nerea', up: { vigueur: 5, tranchant: 5 } }); return 0;`);
  // RU_PART=1 : la descente du bot et les boss ; RU_PART=2 : héros, créatures, variantes, gardiens, salles spéciales (le test « local » de NeoDex s'arrête à 10 min)
  const PART = process.env.RU_PART || '';
  let s = { won: true, shards: 0, calls: 0, ft: 0 }, endT = '', nDoors = 'abysses', relicUI = 2, most = 99, ray = true, quake = true, heads = true;
  if (PART !== '2') {
  await RU(`const r0 = { gardienne: 1.5, veilleur: 1.5, reine: 1.5, archonte: 1.6, colosse: 1, taureau: 0.9, coeur: 2, astre: 1.6, neant: 1.7 }; const o = R.S; setInterval(() => { for (const F of (R.S || o).foes) F.r0 = r0[F.type] ?? 0.4; }, 50); return 0;`);
  await sleep(1600); await shot('1-salle');
  const c = await waitFor(s => s.scr === 'choice', 60000); await sleep(400); await shot('2-benediction');
  if (c.scr === 'choice') await RU('R.pickBless(0); return 0;');
  await waitFor(s => s.phase === 'doors', 20000); await sleep(900); await shot('3-portes');
  // une salle avec les ennemis des étages profonds
  await waitFor(s => s.room === 1, 20000);
  await RU("R.S.room.waves = [[['spectre', null], ['porteur', null], ['archer', 'vif'], ['taureau', null]]]; return 0;");
  await waitFor(s => s.foes.length === 4 && s.foes.every(f => f[1] !== 'spawn'), 20000);
  await RU('R.S.stop = 100000; return 0;');
  await portrait('spectre', 3, 2.0, '4a-spectre'); await portrait('porteur', 3, 2.0, '4b-porteur'); await portrait('archer', 3, 2.0, '4c-archere'); await portrait('taureau', 4.2, 2.8, '4d-taureau');
  await RU("const H = R.S.hero, a = H.face; R.look([H.x + Math.sin(a) * 3 + Math.cos(a) * 1.2, 1.8, H.z + Math.cos(a) * 3 - Math.sin(a) * 1.2], [H.x, 1.05, H.z]); return 0;"); await sleep(400); await shot('4e-nerea-dagues');
  await RU("R.look(null); R.S.stop = 0; return 0;");
  await waitFor(s => s.foes.some(f => f[1] === 'tele'), 15000); await sleep(250); await shot('5-combat');
  // la Crypte, puis les Jardins et leur Reine
  await exitTo('combat', 1, 2); await waitFor(s => s.room === 3 && s.foes.some(f => f[1] !== 'spawn'), 20000); await sleep(1200); await shot('6-crypte');
  await exitTo('boss', 2, 7); await waitFor(s => s.kind === 'boss' && s.foes.some(f => f[1] !== 'spawn'), 20000); await sleep(800); await shot('7-jardins-reine');
  await RU('R.S.stop = 100000; return 0;'); await portrait('reine', 7, 3.6, '7b-reine'); await RU("R.look(null); R.S.stop = 0; return 0;");
  // le sommet : l'Archonte d'or
  await exitTo('boss', 3, 7); await waitFor(s => s.kind === 'boss' && s.foes.some(f => f[0] === 'archonte' && f[1] !== 'spawn'), 20000); await sleep(300); await shot('8-archonte');
  await RU('R.S.stop = 100000; return 0;'); await portrait('archonte', 7, 3.8, '8b-archonte-pres'); await RU("R.look(null); R.S.stop = 0; return 0;");
  await waitFor(s => s.foes.some(f => f[0] === 'archonte' && f[1] === 'act'), 30000); await sleep(150); await shot('8c-attaque');
  await RU("const F = R.S.foes.find(f => f.type === 'archonte'); if (F) F.hp = Math.min(F.hp, Math.round(F.max * 0.52)); return 0;");
  await waitFor(s => s.foes.some(f => f[0] === 'archonte' && f[1] === 'roar'), 30000); await sleep(900); await shot('8d-phase2');
  await RU("for (const F of R.S.foes) F.hp = Math.min(F.hp, F.type === 'archonte' ? Math.round(F.max * 0.12) : 1); return 0;");   // 0.10 : le jeu est plus dur, les statues appelées par l'Archonte ne doivent pas retenir le test
  // déjà gagné une fois : l'Archonte vaincu ouvre des portes (remonter, les Abysses, le Ciel brisé)
  const rc = await waitFor(s => s.scr === 'choice' || s.phase === 'doors', 150000); await sleep(500); await shot('9-relique');
  relicUI = await count("document.querySelectorAll('#ruCards .ruRelic').length");
  if (rc.scr === 'choice') await RU('R.pickBless(0); return 0;');
  await waitFor(s => s.phase === 'doors', 30000); await sleep(600); await shot('9a-portes-finales');
  nDoors = await count('R.S.room.doors.map(D => D.reward).join(",")');
  // le Cœur du temple : il ne bouge pas, il fait pleuvoir ses orbes
  await exitTo('boss', 4, 3); await waitFor(s => s.foes.some(f => f[0] === 'coeur' && f[1] !== 'spawn'), 20000); await sleep(600); await shot('10a-coeur');
  await RU('R.S.stop = 100000; return 0;'); await portrait('coeur', 9, 4.2, '10b-coeur-pres'); await RU("R.look(null); R.S.stop = 0; return 0;");
  await RU("const F = R.S.foes.find(f => f.type === 'coeur'); if (F) F.hp = Math.round(F.max * 0.5); return 0;");
  // le héros tenu à distance : de près, le Cœur frappe au lieu de tirer
  const t0 = Date.now(); most = 0; while (Date.now() - t0 < 40000 && most < 26) { most = Math.max(most, await count('(R.S.hero.x = 0, R.S.hero.z = R.S.room.layout.r - 1.5, R.S.projs.length)')); await sleep(100); }
  await shot('10c-coeur-motifs');
  // l'Astre déchu : le rayon
  await exitTo('boss', 5, 3); await waitFor(s => s.foes.some(f => f[0] === 'astre' && f[1] !== 'spawn'), 20000); await sleep(500); await shot('11a-astre');
  const t1 = Date.now(); ray = false; while (Date.now() - t1 < 40000 && !ray) { ray = await count("!!R.S.foes.find(f => f.type === 'astre' && f.st === 'act' && f.atk === 1)"); if (!ray) await sleep(80); }
  await sleep(500); await shot('11b-astre-rayon');
  // le Néant : le dernier ; vaincu, la descente est gagnée
  await exitTo('boss', 6, 3); await waitFor(s => s.foes.some(f => f[0] === 'neant' && f[1] !== 'spawn'), 20000); await sleep(500);
  await RU('R.S.stop = 100000; return 0;'); await portrait('neant', 8, 4.2, '12a-neant'); await RU("R.look(null); R.S.stop = 0; return 0;");
  await RU("const F = R.S.foes.find(f => f.type === 'neant'); if (F) F.hp = Math.round(F.max * 0.26); return 0;");
  await waitFor(s => s.foes.some(f => f[0] === 'neant' && f[1] === 'roar'), 40000); await sleep(1500); await shot('12b-neant-phase3');
  await RU("const F = R.S.foes.find(f => f.type === 'neant'); if (F) F.hp = Math.min(F.hp, 60); return 0;");
  await waitFor(s => s.won || s.scr === 'end', 150000); await sleep(3500); await shot('13-fin');
  s = await st(); endT = await count("document.getElementById('ruEndT').textContent");
  }
  if (PART !== '1') {
  // le Codex des reliques (la moitié trouvée) ; dans la partie 2 seule, le menu est encore à l'écran
  if (PART === '2') {
    await RU("R.toAtelier(); const p = R.prog(); p.rseen = {}; p.sseen = { orage: 1, menagerie: 1 }; return 0;"); await sleep(800);
    await RU("const p = R.prog(); const ids = ['foudre','artemis','hibou','chiot','pacte','aureole','balance','sandales','grenade','essaim','calice','tyche','cor','narcisse','persee','faux','harpe']; for (const id of ids) p.rseen[id] = 1; return 0;");
    await RU('R.book(); return 0;'); await sleep(400); await pj(`(document.querySelector('#ruBookIn .ruRcH') || document.body).scrollIntoView(); 0`); await sleep(600); await shot('22a-codex-reliques'); await pj(`document.getElementById('ruBookX').click(); 0`);
  }
  // les héros et leurs armes, puis toutes les nouvelles créatures
  const hero = async (name, d = 2.6) => { await RU(`const H = R.S.hero, a = H.face; R.look([H.x + Math.sin(a) * ${d} + Math.cos(a) * ${d * 0.45}, 1.7, H.z + Math.cos(a) * ${d} - Math.sin(a) * ${d * 0.45}], [H.x, 1.0, H.z]); return 0;`); await sleep(350); await shot(name); };
  const until = async (code, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await count(code)) return true; await sleep(30); } return false; };
  const tanks = () => RU(`const S = R.S; if (S.run.choice) R.pickBless(0); for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['golem', null], ['cyclope', null], ['sentinelle', null]]]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
  const all = "{ glaive: true, lance: true, marteau: true, dagues: true, arc: true, fouet: true, labrys: true, cestes: true, trident: true }";
  await RU(`R.newRun(8, { hero: 'thoros', weapon: 'labrys', weapons: ${all} }); R.S.forceSpc = true; return 0;`); await sleep(1800); await tanks();
  await sleep(2500);
  quake = await until("R.S.hero.st === 'throw' && R.S.hero.t >= 6", 30000); await RU('R.S.stop = 100000; return 0;'); await hero('14a-thoros-seisme', 3.4); await RU("R.look(null); R.S.stop = 0; return 0;");
  await until("R.S.hero.st === 'atk' && R.S.hero.k === 2 && R.S.hero.t >= 16", 30000); await RU('R.S.stop = 100000; return 0;'); await hero('14b-thoros-labrys'); await RU("R.look(null); R.S.stop = 0; return 0;");
  const groups = [['hoplite', 'satyre', 'harpie', 'meduse', 'pretresse'], ['cyclope', 'hydre', 'automate', 'braise', 'lynx'], ['minotaure', 'sphinx', 'golem']];
  let gi = 0;
  for (const g of groups) {
    await RU(`const S = R.S; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [${JSON.stringify(g.map(t => [t, null]))}]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
    await waitFor(s => s.foes.length >= g.length && s.foes.every(f => f[1] !== 'spawn'), 20000);
    await sleep(500); await RU('R.S.stop = 100000; return 0;');
    for (const t of g) { const big = ['cyclope', 'minotaure', 'sphinx', 'golem'].includes(t); await portrait(t, big ? 4.6 : 3, big ? 2.9 : 1.9, '15' + 'abcdefghijklmn'[gi++] + '-' + t); }
    await RU("R.look(null); R.S.stop = 0; return 0;");
  }
  await sleep(1500); await shot('15z-melee');
  // l'Hydre se brise en trois têtes
  await RU(`const S = R.S; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['hydre', null]]]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
  await until("R.S.foes.some(F => F.type === 'hydre' && F.st !== 'spawn')", 20000);
  await RU("const F = R.S.foes.find(F => F.type === 'hydre'); if (F) F.hp = 1; return 0;");
  heads = await until("R.S.foes.filter(F => F.type === 'hydrillon').length >= 3", 20000);
  // Néréa à l'arc et au fouet, Thoros au trident et aux cestes
  await RU(`R.newRun(9, { hero: 'nerea', weapon: 'aiguilles', weapons: ${all} }); R.S.forceSpc = false; return 0;`); await sleep(1800); await tanks(); await sleep(2500);
  await until("R.S.hero.st === 'atk' && R.S.hero.k === 2 && R.S.hero.t >= R.S.run.W.combo[2].start - 2", 30000); await RU('R.S.stop = 100000; return 0;'); await hero('16a-nerea-arc'); await RU("R.look(null); R.S.stop = 0; return 0;");
  await sleep(700); await shot('16b-fleches');
  await RU(`R.newRun(10, { hero: 'nerea', weapon: 'eventails', weapons: ${all} }); R.S.forceSpc = false; return 0;`); await sleep(1800); await tanks(); await sleep(2500);
  await until("R.S.hero.st === 'atk' && R.S.hero.t >= 8", 30000); await RU('R.S.stop = 100000; return 0;'); await hero('16c-nerea-fouet'); await RU("R.look(null); R.S.stop = 0; return 0;");
  await RU(`R.newRun(11, { hero: 'thoros', weapon: 'ancre', weapons: ${all} }); R.S.forceSpc = false; return 0;`); await sleep(1800); await tanks(); await sleep(2500);
  await until("R.S.hero.st === 'atk' && R.S.hero.k === 2 && R.S.hero.t >= R.S.run.W.combo[2].start + 2", 30000); await sleep(150); await shot('16d-thoros-trident');
  await RU(`R.newRun(12, { hero: 'thoros', weapon: 'cestes', weapons: ${all} }); R.S.forceSpc = false; return 0;`); await sleep(1800); await tanks(); await sleep(2500);
  await until("R.S.hero.st === 'atk' && R.S.hero.t >= 4", 30000); await RU('R.S.stop = 100000; return 0;'); await hero('16e-thoros-cestes'); await RU("R.look(null); R.S.stop = 0; return 0;");
  // les variantes : sept créatures, chacune dans une variante
  const vars = [['hoplite', 'glace'], ['satyre', 'ardent'], ['cyclope', 'geant'], ['meduse', 'ombre'], ['lynx', 'venin'], ['golem', 'foudre'], ['pretresse', 'double']];
  await RU(`const S = R.S; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [${JSON.stringify(vars.map(([t, a]) => [t, null, a]))}]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
  await waitFor(s => s.foes.length >= 7 && s.foes.every(f => f[1] !== 'spawn'), 20000); await sleep(500); await RU('R.S.stop = 100000; return 0;');
  await shot('17a-variantes');
  gi = 0; for (const [t, a] of vars) { const big = ['cyclope', 'golem'].includes(t); await portrait(t, big ? 5.4 : 3, big ? 3.2 : 1.9, '17' + 'bcdefgh'[gi++] + '-' + t + '-' + a); }
  const affs = await RU('return R.S.foes.filter(F => F.aff).length;');
  await RU("R.look(null); R.S.stop = 0; return 0;");
  // les nouveaux gardiens, chacun dans son étage (les quatre de la seconde route et les quatre autres)
  const gards = [[7, 'triton'], [8, 'talos'], [9, 'asterion'], [10, 'sibylle'], [0, 'heraut'], [1, 'thanatos'], [2, 'chimere'], [3, 'cronos']];
  gi = 0; for (const [fl, b] of gards) {
    await RU(`R.newRun(${30 + gi}, { hero: 'ilias', start: ${fl} }); return 0;`); await sleep(1500);
    await RU(`const S = R.S; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['${b}', null]]]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
    await waitFor(s => s.foes.length >= 1 && s.foes.every(f => f[1] !== 'spawn' && f[1] !== 'roar'), 20000); await sleep(400);
    if (gi < 4) await shot('18' + 'abcd'[gi] + '-etage-' + fl);
    await RU('R.S.stop = 100000; return 0;'); await portrait(b, 9, 5, '19' + 'abcdefgh'[gi] + '-' + b); await RU("R.look(null); R.S.stop = 0; return 0;"); gi++;
  }
  // le nouveau bandeau de combat, les salles du diable, de l'ange et la boutique
  await RU(`R.newRun(40, { hero: 'nerea', start: 1 }); return 0;`); await sleep(1800); await tanks(); await sleep(2500); await shot('20a-hud');
  const deals = [];
  for (const k of ['diable', 'ange', 'boutique']) {
    await RU('R.S.run.dust = 300; return 0;'); await exitTo(k, 1, 3);
    const c = await waitFor(s => s.scr === 'choice', 20000); await sleep(700); await shot('20' + { diable: 'b', ange: 'c', boutique: 'd' }[k] + '-' + k);
    deals.push(k + ':' + await count("document.querySelectorAll('#ruCards .ruCard').length"));
    if (c.scr === 'choice') await RU("R.pickBless(R.S.run.choice.opts.length - 1); return 0;"); await sleep(400);
  }
  // les six familiers, une élite et son aura, les chiffres de dégâts, la nouvelle barre de vie
  await RU(`R.newRun(41, { hero: 'thoros', start: 0 }); return 0;`); await sleep(1500);
  await RU(`const S = R.S; if (S.run.choice) R.pickBless(0); for (const id of ['hibou', 'serpent', 'feu_follet', 'chiot', 'essaim', 'poulain', 'cor']) S.run.relics[id] = 1; S.hero.hp = Math.round(S.run.maxHp * 0.62); for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [[['golem', 'blinde'], ['sentinelle', null], ['furie', null], ['sentinelle', null]]]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
  await waitFor(s => s.foes.length >= 4 && s.foes.every(f => f[1] !== 'spawn'), 20000); await sleep(2600); await shot('23a-familiers');
  const fams = await count("Object.keys(R.S.fam || {}).length"); const nums = await count("document.querySelectorAll('#ruNums b').length");
  await RU(`const H = R.S.hero; R.look([H.x + 3.2, 2.6, H.z + 3.2], [H.x, 0.8, H.z]); return 0;`); await sleep(500); await shot('23b-familiers-pres'); await RU("R.look(null); return 0;");
  if (fams !== 6) throw new Error('familiers : ' + fams);
  if (!(nums > 0)) throw new Error('pas de chiffres de dégâts');
  // 0.9 : Brontès, un mini-gardien, deux soutiens, un champion, un coffre d'or, une relique et une clé au sol, l'objet actif, l'enchaînement, puis l'inventaire (Tab)
  await RU(`R.newRun(42, { hero: 'brontes', start: 1 }); return 0;`); await sleep(1500);
  await RU(`const S = R.S; if (S.run.choice) R.pickBless(0); S.run.relics.feu_gregeois = 1; S.run.active = 'feu_gregeois'; S.run.charge = 6; S.run.keys = 2; S.run.relics.verre = 1; S.run.relics.hibou = 1; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight';
    S.room.waves = [[['cyclope', null, null, { mini: 'le Terrible' }], ['sentinelle', 'protecteur', null], ['furie', 'etendard', null], ['satyre', null, 'ardent', { champ: 'glace' }]]]; S.room.wave = -1; S.room.waveT = 1;
    S.pickups = [{ id: 9001, kind: 'coffre_or', x: 3.2, z: -2, t: 0 }, { id: 9002, kind: 'relique', x: -3, z: 1, t: 0 }, { id: 9003, kind: 'cle', x: -2, z: 3, t: 0 }]; return 0;`);
  await waitFor(s => s.foes.length >= 4 && s.foes.every(f => f[1] !== 'spawn'), 20000); await RU('R.S.combo = 37; R.S.comboT = 240; R.S.hero.inv = 600; return 0;'); await sleep(1200); await shot('24a-mini-gardien');
  const mini = await count("R.S.foes.some(F => F.mini) && !document.getElementById('ruBoss').hidden && document.getElementById('ruBossN').textContent.includes('Terrible')");
  const champ = await count("R.S.foes.some(F => F.champ && F.aff2)"), act = await count("!document.getElementById('ruAbA').hidden"), combo = await count("!document.getElementById('ruCombo').hidden");
  await pj(`document.getElementById('ruCv').dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', bubbles: true })); 0`); await sleep(500); await shot('24b-inventaire');
  const inv = await count("document.querySelectorAll('#ruInv .ruRc').length");
  await pj(`document.getElementById('ruCv').dispatchEvent(new KeyboardEvent('keyup', { code: 'Tab', bubbles: true })); 0`);
  if (!mini || !champ || !act || !combo || inv < 3) throw new Error('0.9 : ' + JSON.stringify({ mini, champ, act, combo, inv }));
  // le plein écran (touche F) : le jeu prend tout l'écran puis en sort
  await pj(`document.getElementById('ruCv').dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true })); 0`); await sleep(900); const fsOn = await count('!!document.fullscreenElement'); await shot('24c-plein-ecran');
  await pj(`document.getElementById('ruCv').dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyF', bubbles: true })); document.getElementById('ruCv').dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true })); 0`); await sleep(900); const fsOff = await count('!document.fullscreenElement');
  if (!fsOn || !fsOff) throw new Error('plein écran : ' + JSON.stringify({ fsOn, fsOff }));
  // une galerie de créatures parentes
  const kin = ['cariatide', 'cerbereau', 'sanglier', 'seraphin', 'tete_cerbere', 'griffon', 'bete_abime', 'lion'];
  for (const [gi2, g] of [kin.slice(0, 4), kin.slice(4)].entries()) {
    await RU(`const S = R.S; for (const F of S.foes) F.hp = 0; S.foes.length = 0; S.room.phase = 'fight'; S.room.waves = [${JSON.stringify(g.map(t => [t, null]))}]; S.room.wave = -1; S.room.waveT = 1; return 0;`);
    await waitFor(s => s.foes.length >= g.length && s.foes.every(f => f[1] !== 'spawn'), 20000); await sleep(500); await RU('R.S.stop = 100000; return 0;');
    for (const [j, t] of g.entries()) await portrait(t, 4.4, 2.6, '21' + 'abcdefgh'[gi2 * 4 + j] + '-' + t);
    await RU("R.look(null); R.S.stop = 0; return 0;");
  }
  if (deals.join() !== 'diable:3,ange:3,boutique:4') throw new Error('salles spéciales : ' + deals.join() + ' ' + await pj(`JSON.stringify({ e: window.__e, scr: document.getElementById('ruCv').__ru.scr, op: document.getElementById('ruFade').style.opacity, ph: document.getElementById('ruCv').__ru.S.room.phase, f: document.getElementById('ruCv').__ru.S.f, kind: document.getElementById('ruCv').__ru.S.room.kind, foes: document.getElementById('ruCv').__ru.S.foes.map(F => F.type + '/' + F.st + '/' + F.hp + '/' + Math.round(F.x) + ',' + Math.round(F.z)), waves: JSON.stringify(document.getElementById('ruCv').__ru.S.room.waves).slice(0, 200), wave: document.getElementById('ruCv').__ru.S.room.wave, choice: !!document.getElementById('ruCv').__ru.S.run.choice, stop: document.getElementById('ruCv').__ru.S.stop })`));
  if (affs < 7) throw new Error('les variantes ne sont pas toutes là : ' + affs);
  }
  const errs = await pj('JSON.stringify(__e)');
  if (errs !== '[]') throw new Error('erreurs dans la page : ' + errs);
  if (relicUI !== 2) throw new Error('pas de choix de relique après l\'Archonte : ' + relicUI);
  if (!nDoors.includes('abysses')) throw new Error('pas de porte vers les Abysses : ' + nDoors);
  if (most < 15) throw new Error('le Cœur ne tire pas ses motifs : ' + most);
  if (!ray) throw new Error("l'Astre n'a pas lancé son rayon");
  if (!quake) throw new Error('Thoros ne lance pas son séisme');
  if (!heads) throw new Error("l'Hydre ne se brise pas en trois têtes");
  if (!s.won) throw new Error("le bot n'a pas vaincu le Néant : " + JSON.stringify(s));
  return 'portes ' + nDoors + ', ' + most + ' orbes du Cœur, rayon de l\'Astre, Néant vaincu (« ' + endT + ' »), ' + s.shards + ' éclats, ' + s.calls + ' dessins par image, image en ' + s.ft + ' ms';
};
