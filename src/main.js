// Rupture : le point d'entrée du plugin. Relie la simulation (src/sim), le dessin en 3D (src/render), le son (src/audio.js),
// les commandes (clavier, souris, manette) et l'interface (Atelier, choix des bénédictions, vie, pause, fin de descente).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HZ, NOIN, stateHash } from './sim/core.js';
import { newRun as simNewRun, step, choose, nextRoom, runDust, reroll, ferveurMods, dep, dodgeMax, dodgeCd, FAMS, FINISH, MAST_COST, MAST_DMG } from './sim/sim.js';
import { HERO, CHARS, RELICS, SYNERGIES, WEAPONS, SPECIALS, heroArmes, AFFIXES, AFFIX_IDS, FOES, GODS, BLESS, UPGRADES, FLOORS, floorOf, FERVEUR, FERVEUR_MAX, TABLETS, ENDINGS } from './sim/data.js';
import { makeHero, makeFoe, heroPose, foePose, applyPose, updateScarf, tipWorld, baseWorld } from './render/figures.js';
import { makeRoom, REWARD_COLOR } from './render/room.js';
const HEX = c => '#' + (c ?? 0xffd27a).toString(16).padStart(6, '0');
import { makeShards, makeParticles, makeTele, makeRings, makeTrail, makeHaz, makeBolts } from './render/fx.js';
import { goldMat, bronzeMat, stoneMat } from './render/marble.js';
import { makeAudio } from './audio.js';
import CSS from './style.css';
import { makeHub, HUB_R } from './hub.js';
import { STORY, STORY_CHOICES } from './story.js';

const QUAL = {
  bas: { pr: 0.75, shadows: true, shadowSize: 1024, bloom: false, dust: 120, shardsPerKill: 28, maxShards: 260, aa: false },
  moyen: { pr: 1, shadows: true, shadowSize: 2048, bloom: true, dust: 260, shardsPerKill: 46, maxShards: 600, aa: true },
  haut: { pr: 1.5, shadows: true, shadowSize: 4096, bloom: true, dust: 400, shardsPerKill: 60, maxShards: 600, aa: true, ao: true, wet: true, motes: 320 },   // ao, sol poli et poussière dans les rayons : Élevé seulement (Moyen garde ses 60 i/s)
};
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const RARITY = ['', 'commune', 'rare', 'épique', 'héroïque'];
const TABS = ['jouer', 'reglages'];   // 0.10 : le reste est dans le sanctuaire, on y marche
const TAB_NAME = { jouer: 'Jouer', heros: 'Héros', armes: 'Armurerie', atelier: "L'Atelier", ferveur: 'Ferveur', codex: 'Codex', reglages: 'Réglages' };
const VARIABLE = Object.keys(FOES).filter(k => !FOES[k].boss && FLOORS.some(F => F.pool.includes(k)));   // les créatures qui ont leurs sept variantes
const DOOR_NAME = { mini: 'Un mini-gardien : une relique, une clé et un cœur', ascend: 'Remonter vers la lumière : la descente est gagnée', abysses: 'Descendre dans les Abysses', ciel: 'Monter au Ciel brisé', faille: 'Entrer dans la Faille', sanctuaire: 'La porte cachée : le Sanctuaire du Sculpteur',
  relique: 'Une relique du temple', vie: 'Ambroisie', vitalite: 'Cœur de marbre', affutage: 'Pierre à aiguiser', poussiere: "Poussière d'or", fontaine: 'Fontaine', boss: 'Le gardien de l\'étage',
  boutique: 'La boutique de Charon', diable: 'Le pacte du diable', ange: 'L\'autel de l\'ange', defi: 'Salle du défi : une vague d\'élites de plus, une relique', maudite: 'Salle maudite : elle coûte de la vie, trois reliques maudites au choix', secrete: 'Un passage secret' };
// ce que donne chaque porte, dit en clair sous son nom
const DOOR_TXT = { relique: 'Une relique au choix parmi trois', vie: 'Rend 35 points de vie', vitalite: '+20 points de vie maximum, pour toute la descente', affutage: '+12 % de dégâts, pour toute la descente',
  poussiere: 'De la poussière d\'or, gardée après la descente', fontaine: 'Rend 40 % de la vie', boutique: 'Des reliques à acheter avec la poussière d\'or', diable: 'Deux reliques fortes, payées en vie maximum',
  ange: 'Deux reliques bénies au choix', secrete: 'De la poussière d\'or et une relique au choix', mini: '', boss: '', defi: '', maudite: '', god: 'Un bienfait de ce dieu au choix parmi trois' };
// les salles consacrées : ce que le dieu fait dans toute la salle
const HOLY_TXT = { ilyra: 'la foudre tombe sur toi comme sur les statues', morvane: 'un froid qui ralentit tout le monde', aurane: 'le feu prend au sol', keos: 'des rafales poussent tout le monde',
  thalassa: 'la salle est inondée, l\'eau trempe les statues', ghera: 'des rochers tombent sur toi comme sur les statues', haima: 'les statues saignent, toi aussi un peu ; chaque statue brisée te soigne', chronia: 'le temps ralentit, les statues puis toi' };
// la couleur de chaque gardien : elle envahit la salle quand il apparaît
const BOSS_COL = { gardienne: 0xffd59a, veilleur: 0x9a7bff, reine: 0x8fe07a, archonte: 0xffd24a, heraut: 0xfff0c8, triton: 0x6fe0ff, thanatos: 0xb07aff, talos: 0xff7a2a,
  chimere: 0xff5a3a, asterion: 0xd8904a, cronos: 0xffc040, sibylle: 0x7fa8ff, coeur: 0xff3a2a, astre: 0xffe08a, neant: 0xa070ff, sculpteur: 0x9fffd0,
  orateur: 0xffc070, pallas: 0x7fc8ff, contremaitre: 0xc8d4e8, argyra: 0xd8e4ff, champion_arene: 0xff8a5a, hippolyte: 0xff5a5a, roi_mort: 0x2fe0c8, psychopompe: 0x7fffe0 };
const FINAL_TXT = { coeur: 'Le Cœur s\'est tu', astre: 'L\'Astre est éteint', neant: 'Le Néant est brisé', sculpteur: 'Le Sculpteur repose' };
const esc = s => String(s).replace(/[&<>\x22]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\x22": "&quot;" }[c]));   // \x22 : le guillemet, écrit ainsi pour que l'outil des traductions ne se perde pas dans le code compacté

export default async function (ctx) {
  const view = ctx.view || document.body, tr = ctx.t || ((s, p) => p ? s.replace(/\{(\w+)\}/g, (_, k) => p[k] ?? '') : s), host = ctx.host;
  host?.addStyle?.(CSS);
  // une touche à l'écran : le clavier ou la manette, selon ce qu'on a touché en dernier (la classe ruPad de la vue choisit)
  const pad1 = b => `<i class="ruG ruG${b}">${b === 'Start' ? '≡' : b}</i>`;
  const key = (kb, b) => `<span class="kb"><kbd>${esc(tr(kb))}</kbd></span><span class="pad">${pad1(b)}</span>`;
  view.classList.add('ruView');
  view.innerHTML = `<div class="ruWrap"><canvas id="ruCv" tabindex="0" aria-label="Rupture"></canvas>
    <div class="ruVig" id="ruVig"></div><div class="ruHurt" id="ruHurt"></div><div class="ruFade" id="ruFade"></div>
    <div class="ruHud" id="ruHud" hidden>
      <div class="ruTop"><div class="ruRoom" id="ruRoom"></div><div class="ruPath" id="ruPath"></div><div class="ruBless" id="ruBless"></div><div class="ruRelics" id="ruRelics"></div></div>
      <div class="ruDust" id="ruDust"></div><div class="ruFoes" id="ruFoes"></div>
      <div class="ruBoss" id="ruBoss" hidden><span id="ruBossN"></span><div class="ruBossBar"><div class="ruLifeLag" id="ruBossLag"></div><div class="ruLifeIn" id="ruBossIn"></div></div></div>
      <div class="ruBottom">
        <div class="ruPlate ruP2" id="ruMed">
          <div class="ruCoin"><b id="ruMedL"></b></div>
          <div class="ruPR">
            <div class="ruHname"><span id="ruHeroN"></span><div class="ruRelay" id="ruRelay"></div></div>
            <div class="ruHp" id="ruLifeB"><div class="ruHpIn"><div class="ruLifeLag" id="ruLifeLag"></div><div class="ruLifeIn" id="ruLife"></div><div class="ruTicks" id="ruTicks"></div><i class="ruShine"></i></div><span id="ruLifeT"></span></div>
            <div class="ruUnder"><div class="ruPips" id="ruPips"></div><div class="ruAegis" id="ruAegis"></div></div>
          </div>
        </div>
        <div class="ruAbil ruA2">${[['ruAbD', tr('Esquive'), key('Espace', 'A'), '<path d="M3 12h12M11 6l6 6-6 6M5 7l-2 5 2 5"/>'], ['ruAbP', tr('Parade'), key('Maj', 'LT'), '<path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z"/>'], ['ruAbS', `<span id="ruAbSN">${tr('Bouclier')}</span>`, key('Clic droit', 'Y'), '<path d="M12 2l2.6 6.6L21 9l-5 4.4L17.6 21 12 17l-5.6 4L8 13.4 3 9l6.4-.4z"/>']].map(([id, n, k, svg]) =>
          `<div class="ruAb" id="${id}"><div class="ruRing"><svg viewBox="0 0 24 24">${svg}</svg><em></em></div><b>${n}</b>${k}</div>`).join('')}<div class="ruAb ruAct" id="ruAbA" hidden><div class="ruRing"><svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v5L5 19a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3L14 8V3"/></svg><em></em></div><b id="ruAbAN"></b>${key('E', 'R3')}</div><div class="ruAb ruRage" id="ruAbR" hidden><div class="ruRing"><svg viewBox="0 0 24 24"><path d="M4 14c3-1 4-6 8-10 0 5 3 6 3 9a3 3 0 0 1-6 0"/></svg><em></em></div><b>${tr('Rythme')}</b></div></div>
      </div>
      <div class="ruWave" id="ruWave"></div>
      <div class="ruPrompt" id="ruPrompt"></div><div class="ruPromptD" id="ruPromptD"></div>
    </div>
    <div class="ruNums" id="ruNums"></div><div class="ruArrows" id="ruArrows"></div><div class="ruInv" id="ruInv" hidden></div><div class="ruCharge" id="ruCharge" hidden></div><div class="ruCombo" id="ruCombo" hidden><b id="ruComboN"></b><small>${esc(tr('Enchaînement'))}</small></div><div class="ruBig" id="ruBig"></div>
    <div class="ruGal" id="ruGal" hidden><div class="ruGalCard"><em id="ruGalK"></em><h2 id="ruGalN"></h2><p id="ruGalL"></p><small id="ruGalS"></small>
      <div class="ruGalNav"><button id="ruGalP" aria-label="${tr('Précédente')}">‹</button><button id="ruGalX">${tr('Fermer')}</button><button id="ruGalNx" aria-label="${tr('Suivante')}">›</button></div>
      <i class="ruGalHelp">${tr('Glisse pour tourner · molette pour approcher · ← → pour changer')}</i></div></div>
    <div class="ruHubUi" id="ruHubUi" hidden><div class="ruPurse" id="ruHubPurse"></div><p class="ruHubHint" id="ruHubHint"></p>
      <div class="ruHubTip" id="ruHubTip" hidden><b id="ruHubTipN"></b><span id="ruHubTipT"></span><em id="ruHubTipA"></em></div></div>
    <div class="ruOver ruBook" id="ruBook" hidden><div class="ruBookIn" id="ruBookIn"></div><button class="ruBtn" id="ruBookX">${tr('Refermer le livre')}</button></div>
    <div class="ruOver ruMenu" id="ruTitle">
      <header class="ruTopBar">
        <div class="ruLogo"><span>RUPTURE</span></div>
        <nav class="ruTabs" id="ruNav"><span class="pad"><i class="ruG ruGLB">LB</i></span><span class="kb"><kbd>Tab</kbd></span>
          ${TABS.map(t => `<button class="ruTab" data-p="${t}">${tr(TAB_NAME[t])}</button>`).join('')}<span class="pad"><i class="ruG ruGRB">RB</i></span></nav>
        <div class="ruPurse" id="ruPurse"></div>
      </header>
      <main class="ruMenuBody" id="ruPage"></main>
      <footer class="ruHints" id="ruHints">
        <span>${key('Entrée', 'A')} ${tr('Valider')}</span><span>${key('Échap', 'B')} ${tr('Retour')}</span><span>${key('Tab', 'LB')}<span class="pad">${pad1('RB')}</span> ${tr('Onglets')}</span><span class="pad">${pad1('Start')} ${tr('Descendre')}</span>
      </footer>
    </div>
    <div class="ruOver ruChoice" id="ruChoice" hidden><h2 id="ruChoiceT"></h2><p class="ruSub" id="ruChoiceS"></p><div class="ruCards" id="ruCards"></div><button class="ruBtn sec" id="ruReroll" hidden></button><p class="ruHint"><span class="kb">${tr('Touches 1, 2, 3 ou clic')}</span><span class="pad">${tr('Stick pour choisir, A pour prendre, X pour relancer')}</span></p></div>
    <div class="ruOver" id="ruPause" hidden><h2>${tr('Pause')}</h2>
      <button class="ruBtn" id="ruResume">${tr('Reprendre')}</button><button class="ruBtn sec" id="ruQuit">${tr('Abandonner la descente')}</button>
      <div class="ruSet" id="ruPauseSet"></div>
      <div class="ruPauseBless" id="ruPauseBless"></div>
    </div>
    <div class="ruCine" id="ruCine" hidden><b></b><span></span><small></small></div>
    <div class="ruOver" id="ruEnd" hidden><h2 id="ruEndT"></h2><p class="ruSub" id="ruEndS"></p><div class="ruSheet" id="ruSheet"></div><p class="ruEndD" id="ruEndD"></p><div class="ruStory" id="ruStory" hidden></div><p class="ruEndN" id="ruEndN"></p><button class="ruBtn" id="ruAgain">${tr('Retour au menu')}</button></div>
  </div>`;
  const $ = id => view.querySelector('#' + id), cv = $('ruCv');

  // ---- réglages et progression (gardés dans le dossier du plugin ; écrits seulement quand ils changent)
  let set = { q: 'moyen', shake: true, music: 0.55, fx: 0.9 };
  // titan : les éclats laissés par les gardiens (armes, Éveils) ; fv : la Ferveur la plus haute vaincue par arme ; seen / bseen : le Codex
  let prog = { dust: 0, titan: 0, up: {}, runs: 0, wins: 0, best: 0, kills: 0, bestTime: 0, weapon: 'glaive', weapons: { glaive: true, dagues: true, labrys: true }, wpnOf: {}, eveil: {}, fv: {}, fvSel: 0, seen: {}, bseen: {}, bosses: {}, deepest: 0, hero: 'ilias', heroWins: {}, rseen: {}, tabs: {}, endings: {} };
  try { const d = await ctx.folder?.read('reglages'); if (d) set = Object.assign(set, d); } catch {}
  try { const d = await ctx.folder?.read('progression'); if (d) prog = Object.assign(prog, d, { up: { ...(d.up || {}) }, weapons: { glaive: true, dagues: true, labrys: true, ...(d.weapons || {}) }, wpnOf: { ...(d.wpnOf || {}) } }); } catch {}
  // 0.10 : l'Atelier est propre à chaque héros ; l'Atelier commun d'avant revient au héros qu'on jouait
  if (!prog.upOf || !Object.keys(prog.upOf).length) prog.upOf = { [prog.hero || 'ilias']: { ...(prog.up || {}) } };
  const heroUp = (h = prog.hero) => (prog.upOf[h] ||= {});
  prog.mast ||= {};
  const mastOf = (h = prog.hero) => prog.mast[h + ':' + wpnFor(h)] || 0;   // la maîtrise : propre à chaque couple héros-arme
  // 0.10 : les deux portes des modes. Il faut toutes les fins, trois héros et beaucoup de poussière
  const DOORS = { releve: { nom: 'La Relève', txt: 'Trois héros pour une seule descente : change de héros quand tu veux (R ou la croix vers le bas), chacun garde sa vie, et quand l\'un tombe le suivant reprend avec les reliques et les bénédictions. Les trois derniers héros choisis aux statues partent, celui que tu joues en tête.', cost: 40000 },
    pantheon: { nom: 'Le Panthéon', txt: 'Les gardiens, l\'un après l\'autre : trois par profondeur, puis les quatre gardiens des fins. Entre deux, un dieu au choix. Sans être touché, chaque gardien donne 80 poussières de plus.', cost: 50000 } };
  const heroesOpen = () => Object.keys(CHARS).filter(h => heroOpen(h)).length, endsAll = () => Object.keys(ENDINGS).every(k => prog.endings?.[k]);
  const doorNeed = id => { const nE = Object.keys(ENDINGS).filter(k => prog.endings?.[k]).length, nT = Object.keys(ENDINGS).length;
    return !endsAll() ? tr('Débloque toutes les fins ({n} sur {m})', { n: nE, m: nT }) : heroesOpen() < 3 ? tr('Débloque au moins 3 héros ({n} pour le moment)', { n: heroesOpen() }) : ''; };
  const relayTeam = () => (prog.recent || []).filter(h => h !== prog.hero && CHARS[h] && heroOpen(h)).slice(0, 2).map(h => ({ hero: h, weapon: wpnFor(h), mast: mastOf(h) }));
  const wpnFor = id => { const w = id === prog.hero ? prog.weapon : prog.wpnOf[id]; return heroArmes(id).includes(w) && (prog.weapons[w] || w === CHARS[id].arme) ? w : CHARS[id].arme; };   // chaque héros garde son arme
  prog.weapon = wpnFor(prog.hero);
  // les conditions des héros : descentes, gardien, étage atteint, statues brisées, esquives parfaites, gardiens différents, pactes, reliques de l'ange, victoires avec d'autres héros
  const heroNeed = id => { const u = CHARS[id].unlock || {}, nb = Object.keys(prog.bosses || {}).filter(b => FOES[b]?.boss).length;
    if (u.dust) return [!!prog.heroBought?.[id], tr('Coûte {n} poussière ({m} pour le moment)', { n: u.dust, m: prog.dust })];   // 0.10 : les trois héros achetés
    if (u.runs) return [prog.runs >= u.runs, tr('Fais {n} descentes ({m} pour le moment)', { n: u.runs, m: prog.runs })];
    if (u.boss) return [!!prog.bosses[u.boss], tr('Vaincs {b}', { b: tr(FOES[u.boss].nom) })];
    if (u.floor) return [!!prog.fseen?.[u.floor], tr('Atteins {f}', { f: tr(FLOORS.find(F => F.id === u.floor).nom) })];
    if (u.kills) return [prog.kills >= u.kills, tr('Brise {n} statues ({m} pour le moment)', { n: u.kills, m: prog.kills })];
    if (u.perfect) return [(prog.perfectAll || 0) >= u.perfect, tr('Réussis {n} esquives parfaites ({m} pour le moment)', { n: u.perfect, m: prog.perfectAll || 0 })];
    if (u.gardiens) return [nb >= u.gardiens, tr('Vaincs {n} gardiens différents ({m} pour le moment)', { n: u.gardiens, m: nb })];
    if (u.devils) return [(prog.devils || 0) >= u.devils, tr('Prends {n} reliques au diable ({m} pour le moment)', { n: u.devils, m: prog.devils || 0 })];
    if (u.angels) return [(prog.angels || 0) >= u.angels, tr('Reçois {n} reliques de l\'ange ({m} pour le moment)', { n: u.angels, m: prog.angels || 0 })];
    if (u.winsWith) return [u.winsWith.every(h => prog.heroWins[h]), tr('Gagne une descente avec {h}', { h: u.winsWith.map(h => tr(CHARS[h].nom)).join(', ') })];
    return [true, ''];
  };
  const heroOpen = id => heroNeed(id)[0], heroLock = id => heroNeed(id)[1];
  const fvTotal = () => (prog.fvPick || []).reduce((a, b) => a + (b || 0), 0);
  const fvOpen = () => prog.wins ? Math.min(FERVEUR_MAX, Math.max(-1, ...Object.values(prog.fv)) + 1) : 0;   // la Ferveur la plus haute qu'on peut choisir
  let Q = QUAL[set.q] || QUAL.moyen;
  const saveSet = () => { try { ctx.folder?.write('reglages', set); } catch {} };
  const saveProg = () => { try { ctx.folder?.write('progression', prog); } catch {} };
  const unlock = id => { try { ctx.games?.unlock(id, true)?.catch?.(() => {}); } catch {} };
  const record = (k, v) => { try { ctx.games?.record(k, v)?.catch?.(() => {}); } catch {} };

  // ---- le moteur 3D
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: !Q.bloom, powerPreference: 'high-performance' });
  // la carte graphique peut reprendre le contexte 3D (trop d'applis 3D, pilote relancé) : sans preventDefault il ne revient jamais et l'écran reste noir
  cv.addEventListener('webglcontextlost', e => e.preventDefault()); cv.addEventListener('webglcontextrestored', () => { buildPost(); resize(true); });
  R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.8; R.outputColorSpace = THREE.SRGBColorSpace;
  R.shadowMap.enabled = Q.shadows; R.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xcfae84, 0.0065);
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.3;
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.5, 200);
  const sun = new THREE.DirectionalLight(0xffd2a0, 2.7); sun.position.set(-11, 16, -14); sun.target.position.set(0, 0, 0); scene.add(sun, sun.target);
  sun.castShadow = Q.shadows; sun.shadow.mapSize.setScalar(Q.shadowSize); Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
  scene.add(new THREE.HemisphereLight(0xc4d6ff, 0x5a4636, 0.5));
  const fill = new THREE.DirectionalLight(0x9fb8ff, 0.22); fill.position.set(10, 8, 12); scene.add(fill);

  let composer = null, bloom = null;
  function buildPost() {
    composer?.dispose?.(); composer = null;
    if (!Q.bloom) return;
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: Q.aa ? 4 : 0 });
    composer = new EffectComposer(R, rt); composer.addPass(new RenderPass(scene, cam));
    if (Q.ao) { const ao = new GTAOPass(scene, cam, 256, 256); ao.blendIntensity = 1; ao.updateGtaoMaterial({ radius: 1.3, distanceExponent: 1.6, thickness: 2, scale: 1 });
      // les objets transparents (traînée de l'arme, rayons de soleil, cercles au sol) ne doivent pas faire d'ombre : sinon des taches noires apparaissent
      ao._overrideVisibility = function () { const c = this._visibilityCache; this.scene.traverse(o => { if (o.visible && (o.isPoints || o.isLine || o.isLine2 || o.isSprite || (o.isMesh && o.material && (o.material.transparent || o.material.blending === THREE.AdditiveBlending)))) { o.visible = false; c.push(o); } }); }; ao.setSize = function (w, h) { GTAOPass.prototype.setSize.call(this, Math.max(1, w >> 1), Math.max(1, h >> 1)); }; composer.addPass(ao); }   // les ombres douces dans les coins et sous les statues
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.28, 0.4, 0.97); composer.addPass(bloom); composer.addPass(new OutputPass());
  }
  buildPost();

  const room = makeRoom(scene, Q), shards = makeShards(scene, Q), dust = makeParticles(scene, 900, false), sparks = makeParticles(scene, 600, true);
  const shV = new THREE.Vector3();
  // une statue = 42 pièces : celles qui bougent ensemble (même membre, même matériau) sont fondues en une seule, l'animation ne change pas
  function packFig(f) {
    const keep = new Set(); for (const v of Object.values(f)) for (const o of (Array.isArray(v) ? v : [v])) if (o?.isObject3D) keep.add(o);
    f.packed = []; const groups = []; f.root.traverse(p => { const by = new Map(); for (const o of p.children) if (o.isMesh && !o.children.length && o.visible && !keep.has(o) && !o.isSkinnedMesh && !o.material.transparent) (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); for (const l of by.values()) if (l.length > 1) groups.push([p, l]); });
    for (const [p, l] of groups) {
      const geos = []; let ok = true;
      for (const o of l) { o.updateMatrix(); let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.applyMatrix4(o.matrix); geos.push(g); }
      const geo = ok && mergeGeometries(geos); geos.forEach(g => g.dispose()); if (!geo) continue;
      const M = new THREE.Mesh(geo, l[0].material); M.castShadow = l.some(o => o.castShadow); M.receiveShadow = l.some(o => o.receiveShadow); for (const o of l) o.removeFromParent(); p.add(M); f.packed.push(geo);
    }
  }
  const tele = makeTele(scene), rings = makeRings(scene), trail = makeTrail(scene), haz = makeHaz(scene, stoneMat('marbre', { seed: 9 })), bolts = makeBolts(scene);
  const audio = makeAudio(); audio.vol.music = set.music; audio.vol.fx = set.fx;
  const demo = { kind: 'combat', layout: { r: 11, pillars: [[-5.4, -3.2, 0.75], [5.6, -2.6, 0.75], [-3.4, 5.4, 0.75], [4.2, 5.0, 0.75]] } };
  room.build(demo, 0);
  const hub = makeHub(scene);

  // ---- la descente
  let S = null, scr = 'title', hero = null, menuHero = null, page = 'jouer', foes = new Map(), projM = new Map(), shieldM = null;
  let acc = 0, last = performance.now(), tick = 0, shake = 0, flashHurt = 0, slowVis = 0, lifeLag = 1, bossLag = 1, endT = 0, fade = 0, fadeDir = 0, roomHits = 0, bigCam = 1;
  const camT = new THREE.Vector3(0, 0, 3), camP = new THREE.Vector3(), wind = new THREE.Vector3(0.6, 0, 1.4);

  function clearWorld() {
    for (const f of foes.values()) scene.remove(f.root); foes.clear();
    for (const M0 of [famM, pickM]) { for (const g of M0.values()) scene.remove(g); M0.clear(); }
    for (const m of projM.values()) scene.remove(m); projM.clear();
    for (const m of beamM.values()) { scene.remove(m); m.material.dispose(); } beamM.clear();
    shards.clear(); haz.sync([]);
  }
  let orbBright = false;
  function orbLook(bright) {
    orbBright = bright; foeOrbM.color.setHex(bright ? 0xc8106a : 0xffd0ea); foeOrbM.emissiveIntensity = bright ? 0.7 : 2; foeOrbM.emissive.setHex(0xff2a8a);
    if (set.cb) { foeOrbM.color.setHex(0xffe600); foeOrbM.emissive.setHex(0xffb000); foeOrbM.emissiveIntensity = bright ? 0.5 : 1.4; }   // daltoniens : jaune franc, jamais confondu avec le rouge des annonces
  }
  function enterVisual() {   // la salle où la simulation vient d'entrer : la construire, l'ambiance, la caméra
    clearWorld();
    const Rm = S.room; room.build(Rm, S.run.room); shards.setR(Rm.layout.r);
    const m = room.mood(Rm.kind, S.run.room, S.run.floor); sun.color.setHex(m.sun); scene.fog.color.setHex(m.fog); if (bloom) bloom.strength = m.bright ? 0.16 : 0.28;
    // sur un sol clair, l'orbe des statues pâlit : magenta franc et peu de lueur, pour qu'il se détache
    orbLook(m.bright);
    bigCam = Rm.kind === 'boss' ? 1.5 : 1; audio.setTrack(Rm.kind === 'boss' ? (S.foes.some(F => FOES[F.type].final) || FLOORS[S.run.floor].depth >= 4 ? 'final' : 'boss') : Rm.kind === 'diable' ? 'diable' : ['ange', 'boutique', 'secrete'].includes(Rm.kind) ? 'ange' : FLOORS[S.run.floor].id);
    hero.prev = { x: S.hero.x, z: S.hero.z }; hero.root.rotation.y = S.hero.face; camT.set(S.hero.x, 0, S.hero.z - 2); zoom = 0.72;   // on arrive de près, la caméra recule pour montrer la salle
    roomHits = S.stats.hitsTaken;
  }
  function dressHero() {   // le héros joué : modèle, contour et cercle d'or (refait quand la Relève change de héros)
    if (hero) { scene.remove(hero.root); scene.remove(hero.scarf.mesh); }
    hero = makeHero(S.run.weapon, S.run.hero); scene.add(hero.root); scene.add(hero.scarf.mesh); hero.ph = 0; hero.stepPh = 0;
    heroRM.color.setHex(0xffd24a);
    { hero.mat.userData.u.uRim.value.setHex(0xffd890).multiplyScalar(0.5); const g = new THREE.Group(), d = new THREE.Mesh(footD, footDM), r = new THREE.Mesh(footR, heroRM); d.rotation.x = r.rotation.x = -Math.PI / 2; r.position.y = 0.012; g.add(d, r); g.scale.setScalar(0.62 / (hero.root.scale.x || 1)); g.position.y = 0.02; hero.root.add(g); }   // le héros : contour et cercle d'or
    hero.root.position.set(S.hero.x, 0, S.hero.z); hero.prev = { x: S.hero.x, z: S.hero.z };
  }
  let dbgStart;   // le test choisit l'étage de départ (jamais enregistré)
  function startRun(seed, inHub, mode) {
    closeGal(true);
    if (menuHero) { scene.remove(menuHero.root); scene.remove(menuHero.scarf.mesh); menuHero = null; }
    if (!prog.fvPick) prog.fvPick = FERVEUR.map((_, i) => Math.floor((prog.fvSel || 0) / FERVEUR.length) + (i < (prog.fvSel || 0) % FERVEUR.length ? 1 : 0));   // l'ancienne Ferveur en nombre devient la Ferveur à la carte
    prog.fvSel = fvTotal();
    S = simNewRun(seed ?? (Date.now() & 0xffffff), { start: dbgStart, up: heroUp(), mast: mastOf(), weapon: wpnFor(prog.hero), hero: heroOpen(prog.hero) ? prog.hero : 'ilias',
      ferveur: prog.fvSel, fvPick: prog.fvPick, mode: prog.mode, eveil: prog.eveil, beaten: prog.bosses, tablets: prog.tabs, wins: prog.wins, finals: { coeur: !!prog.bosses.coeur, astre: !!prog.bosses.astre }, relay: mode === 'releve' ? relayTeam() : null, pantheon: mode === 'pantheon' });
    $('ruAbSN').textContent = tr(SPECIALS[S.run.C.spc].nom);
    dressHero();
    hub.show(!!inHub); if (!inHub) show('ruHubUi', false);
    if (inHub) {   // le sanctuaire : une salle sans vagues ni portes, les socles et stèles font les obstacles
      hub.build(prog, hubH); S.hub = true; S.foes = []; S.projs = []; S.haz = []; S.pickups = [];
      S.room = { kind: 'hub', reward: null, layout: { r: HUB_R, pillars: hub.colliders() }, waves: [], wave: -1, waveT: 0, phase: 'hub', doors: [], exit: -1, orb: null, floor: 0, hits0: 0 };
      Object.assign(S.hero, { x: 0, z: 6, face: Math.PI, inv: 0 });
    }
    if (cine) cineEnd(); enterVisual(); lifeLag = 1; endT = 0; acc = 0; fade = 1; fadeDir = -1;
    if (inHub) { hubDoors(); audio.setTrack('menu'); bigCam = 1.75; zoom = 1; return; }   // le sanctuaire se voit de plus haut
    prog.runs++; saveProg(); paintBless();
  }
  shieldM = new THREE.Group();
  { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 40), bronzeMat()); d.castShadow = true; shieldM.add(d);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.016, 6, 48), goldMat()); r.rotation.x = Math.PI / 2; shieldM.add(r); shieldM.visible = false; scene.add(shieldM); }

  // ---- les commandes (clavier et souris, ou manette : la dernière touchée gagne, et les aides à l'écran suivent)
  const keys = new Set(); const mouse = { x: 0, y: 0, l: false, r: false, seen: false }; let prevB = {}, padAim = null, usePad = false, choiceT = 0;
  const K = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
    atk: ['KeyJ'], spc: ['KeyK'], dodge: ['Space'], parry: ['ShiftLeft', 'ShiftRight', 'KeyL'], act: ['KeyE', 'KeyQ'], swap: ['KeyR'], fs: ['KeyF'] };
  const K0 = structuredClone(K); for (const [a, c] of Object.entries(set.keys || {})) if (K[a]) K[a] = [c];   // les touches changées dans les réglages
  const KEY_ACT = [['atk', 'Frapper'], ['spc', 'Capacité spéciale'], ['dodge', 'Esquiver'], ['parry', 'Parer'], ['act', 'Objet / agir'], ['swap', 'Changer de héros (La Relève)'], ['fs', 'Plein écran']];
  const keyName = c => ({ Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj', ControlLeft: 'Ctrl', AltLeft: 'Alt', Enter: 'Entrée', Tab: 'Tab' })[c] || c.replace(/^Key|^Digit/, '');
  view.classList.toggle('ruBigText', !!set.bigtext);
  const down = list => list.some(k => keys.has(k));
  const setPad = v => { if (v !== usePad) { usePad = v; view.classList.toggle('ruPad', v); } };
  cv.addEventListener('keydown', e => {
    if (cine && cine.t > 0.8) { cineEnd(); return; }   // une touche passe la scène de fin
    if (e.code === 'Tab' && scr === 'play') e.preventDefault();   // Tab gardé : les reliques à l'écran
    if (e.repeat) return; keys.add(e.code); setPad(false);
    if (K.fs.includes(e.code)) { toggleFs(); return; }
    if (e.code === 'Escape') togglePause();
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && (scr === 'title' || scr === 'end' || scr === 'pause')) primary();
    if (scr === 'choice') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Numpad1: 0, Numpad2: 1, Numpad3: 2, Numpad4: 3 }[e.code]; if (n != null) pickBless(n); }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  });
  cv.addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
  cv.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * 2 - 1; mouse.y = -((e.clientY - r.top) / r.height * 2 - 1); mouse.seen = true; setPad(false); });
  cv.addEventListener('pointerdown', e => { if (cine && cine.t > 0.8) { cineEnd(); return; } cv.focus(); if (e.button === 0) mouse.l = true; if (e.button === 2) mouse.r = true; setPad(false); });
  view.addEventListener('pointermove', () => setPad(false));
  addEventListener('pointerup', e => { if (e.button === 0) mouse.l = false; if (e.button === 2) mouse.r = false; });
  cv.addEventListener('contextmenu', e => e.preventDefault());
  view.addEventListener('keydown', e => { if (e.target !== cv && scr === 'choice') { const n = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[e.code]; if (n != null) pickBless(n); } });
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3();
  // les vibrations de la manette (les grands chocs, les coups reçus, les parades)
  function rumble(strong, weak, ms) {
    if (!usePad || set.rumble === false) return;
    try { const p = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch {}
  }
  // chaque état a sa vibration : [moteur lourd, moteur léger, durée en ms]
  const RUMBLE = { bolt: [0.3, 0.6, 90], freeze: [0, 0.3, 60], iceburst: [0.4, 0.3, 120], ignite: [0, 0.15, 50], gust: [0, 0.35, 140], flot: [0.3, 0.3, 220], rock: [0.45, 0.1, 80],
    bleed: [0.15, 0, 40], timestop: [0.6, 0, 300], rewind: [0.8, 0.8, 400], stone: [0.2, 0, 80], stonebreak: [0.6, 0.2, 140], aegis: [0.5, 0.2, 120], block: [0.4, 0.2, 90],
    dodge: [0, 0.12, 40], chilled: [0.1, 0.3, 100], poisoned: [0.25, 0, 120], death: [1, 1, 700], holy: [0.3, 0.3, 300] };
  let padPrev = {};
  function readPad() {   // la manette dans les menus (et Start pour la pause), même quand la partie ne tourne pas
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); if (!pad) return null;
    const P = i => !!pad.buttons[i]?.pressed, b = { a: P(0), b: P(1), x: P(2), y: P(3), lb: P(4), rb: P(5), start: P(9) }, ed = k => b[k] && !padPrev[k];
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (pad.buttons.some(x => x.pressed) || Math.hypot(ax, ay) > 0.5 || Math.hypot(pad.axes[2] || 0, pad.axes[3] || 0) > 0.5) setPad(true);
    if (ed('start')) { if (scr === 'title') primary(); else togglePause(); }
    else if (scr !== 'play') {   // les menus : la croix ou le stick déplacent le focus, A valide, B revient, LB et RB changent d'onglet
      const dir = P(12) || ay < -0.6 ? 'up' : P(13) || ay > 0.6 ? 'down' : P(14) || ax < -0.6 ? 'left' : P(15) || ax > 0.6 ? 'right' : null, now = performance.now();
      if (gal) { gal.spin += (pad.axes[2] || ax) * 0.05; gal.zoom = Math.max(0.6, Math.min(1.6, gal.zoom + (pad.axes[3] || 0) * 0.02)); if (ed('lb') || ed('rb')) galStep(ed('rb') ? 1 : -1); }
      else if (dir && (dir !== padPrev.dir || now - padPrev.dirT > 220)) { menuMove(dir); b.dirT = now; } else b.dirT = padPrev.dirT;
      b.dir = dir;
      const ready = scr !== 'choice' || now - choiceT > 450;   // le choix vient d'apparaître : A (l'esquive) ne doit pas prendre une carte par accident
      if (ed('a') && ready) { const a = document.activeElement; if (a && a !== cv && view.contains(a) && a.offsetParent) a.click(); else primary(); }
      if (ed('b')) menuBack();
      if (scr === 'title' && (ed('lb') || ed('rb'))) tabStep(ed('rb') ? 1 : -1);
      if (scr === 'choice' && ed('x') && ready && !$('ruReroll').hidden) $('ruReroll').click();
    }
    padPrev = b; return pad;
  }
  // la visée aidée à la manette : le coup part vers la statue la plus proche dans la direction du stick
  function assist(H, ax, az) {
    const a0 = Math.atan2(ax, az); let best = null, bs = Infinity;
    for (const F of S.foes) {
      if (F.hp <= 0 || F.st === 'spawn') continue;
      const dx = F.x - H.x, dz = F.z - H.z, d = Math.hypot(dx, dz); if (d > 7 + FOES[F.type].r) continue;
      const da = Math.abs(((Math.atan2(dx, dz) - a0) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); if (da > 0.55) continue;
      const sc = d + da * 6; if (sc < bs) { bs = sc; best = [dx, dz]; }
    }
    return best;
  }
  function readInput(pad) {
    const I = { ...NOIN }, H = S.hero;
    let mx = (down(K.right) ? 1 : 0) - (down(K.left) ? 1 : 0), mz = (down(K.down) ? 1 : 0) - (down(K.up) ? 1 : 0);
    const b = { atk: mouse.l || down(K.atk), spc: mouse.r || down(K.spc), dodge: down(K.dodge), parry: down(K.parry), act: down(K.act), swap: down(K.swap) };
    if (pad) {
      const ax = Math.abs(pad.axes[0]) > 0.2 ? pad.axes[0] : 0, az = Math.abs(pad.axes[1]) > 0.2 ? pad.axes[1] : 0;
      if (ax || az) { mx = ax; mz = az; }
      const P = i => !!pad.buttons[i]?.pressed;
      // X ou RT frappe, Y ou RB lance le bouclier, A ou B esquive, LT ou LB pare
      // au sanctuaire, A interagit (X reste la frappe) ; en descente, A esquive
      const inHub = !!S?.hub; b.act ||= P(12) || P(11) || (inHub && P(0)); b.atk ||= P(2) || P(7); b.spc ||= P(3) || P(5); b.dodge ||= (!inHub && P(0)) || P(1); b.parry ||= P(6) || P(4); b.swap ||= !inHub && P(13);
      const rx = pad.axes[2] || 0, rz = pad.axes[3] || 0; padAim = Math.hypot(rx, rz) > 0.35 ? [rx, rz] : null;
    }
    I.mx = mx; I.mz = mz;
    I.hold = b.atk; I.act = !!b.act && !prevB.act;
    I.atk = b.atk && !prevB.atk; I.spc = b.spc && !prevB.spc; I.dodge = b.dodge && !prevB.dodge; I.parry = b.parry && !prevB.parry; I.swap = b.swap && !prevB.swap;
    prevB = b;
    if (usePad) {
      const a = padAim || (Math.hypot(mx, mz) > 0.2 ? [mx, mz] : null); if (a) { I.ax = a[0]; I.az = a[1]; } else { I.ax = Math.sin(H.face); I.az = Math.cos(H.face); }
      if (set.assist !== false) { const t = assist(H, I.ax, I.az); if (t) { I.ax = t[0]; I.az = t[1]; } }
    }
    else if (mouse.seen) { ray.setFromCamera({ x: mouse.x, y: mouse.y }, cam); if (ray.ray.intersectPlane(plane, hitP)) { I.ax = hitP.x - H.x; I.az = hitP.z - H.z; } }
    else { I.ax = Math.sin(H.face); I.az = Math.cos(H.face); }
    return I;
  }

  // ---- les écrans
  const show = (id, v) => { $(id).hidden = !v; };
  function primary() {
    audio.start();
    if (scr === 'title') enterHub();
    else if (scr === 'end') { toAtelier(); }
    else if (scr === 'pause') togglePause();
  }
  // le sanctuaire : après le titre et après chaque descente (toAtelier garde son nom pour les essais)
  function enterHub(where) {
    show('ruEnd', false); show('ruPause', false); show('ruChoice', false); show('ruTitle', false); show('ruHud', false); show('ruBook', false); show('ruHubUi', true);
    clearWorld(); startRun(undefined, true); if (where) Object.assign(S.hero, where); scr = 'play'; hubNear = null; cv.focus();
    $('ruHubHint').textContent = prog.runs ? '' : tr('Approche-toi d\'une statue pour choisir ton héros, d\'une arme pour la prendre, du portail au nord pour descendre');
  }
  function toAtelier() { enterHub(); }
  function toTitle() {
    scr = 'title'; show('ruEnd', false); show('ruHubUi', false); show('ruBook', false); hub.show(false); show('ruPause', false); show('ruHud', false); show('ruChoice', false); show('ruTitle', true);
    if (hero) { scene.remove(hero.root); scene.remove(hero.scarf.mesh); hero = null; }
    clearWorld(); S = null; room.build(demo, 0); const m = room.mood('combat', 0, 0); sun.color.setHex(m.sun); scene.fog.color.setHex(m.fog); audio.setTrack('menu'); bigCam = 1;
    page = 'jouer'; paintMenu(); $('ruGo').focus();
  }
  // ---- le sanctuaire : ce que fait chaque station quand on s'en approche (fiche) et quand on frappe ou appuie sur E (action)
  let hubNear = null;
  const MODE_TXT = { histoire: ['Histoire', 'Pour découvrir le temple : les statues frappent deux fois moins fort, les soins sont plus grands, deux retours à la vie.'], normal: ['Normal', 'Le temple tel qu\'il est pensé.'], mythe: ['Mythe', 'Pour ceux que le temple n\'inquiète plus : statues plus fortes et plus résistantes, moins de soins, 50 % de poussière en plus.'] };
  const FV_PER = FERVEUR_MAX / FERVEUR.length;
  function hubTick(I) {
    const H = S.hero; let best = null, bd = 0.7;
    for (const st of hub.stations) { const d = Math.hypot(st.x - H.x, st.z - H.z) - st.r; if (d < bd) { bd = d; best = st; } }
    hubNear = best;
    if (best?.kind === 'portal' && Math.hypot(best.x - H.x, best.z - H.z) < 1.4) { descend(); return; }
    if (best && best.kind !== 'portal' && I.act) stationAct(best);
  }
  function descend(mode) {   // le portail : on entre dans la lumière et la descente commence (ou une des deux portes)
    audio.start(); hub.show(false); show('ruHubUi', false); hubNear = null;
    startRun(undefined, false, mode); scr = 'play'; show('ruHud', true); cv.focus();
  }
  const hubDoors = () => room.setDoors(['releve', 'pantheon'].filter(id => prog.doors?.[id]).map(id => ({ slot: id === 'releve' ? 0 : 2, reward: id })));   // les portes achetées restent ouvertes
  function hubRefresh() { hub.build(prog, hubH); hubDoors(); S.room.layout.pillars = hub.colliders(); rings.add(S.hero.x, S.hero.z, 1.6, 0xffe2a0); }
  function stationAct(st) {
    const H = S.hero, here = { x: H.x, z: H.z, face: H.face };
    if (st.kind === 'hero') {
      const cost = CHARS[st.id].unlock?.dust;
      if (!heroOpen(st.id) && cost && prog.dust >= cost) { prog.dust -= cost; (prog.heroBought ||= {})[st.id] = true; saveProg(); audio.buy(); audio.bless('titan'); spark(st.x, 1.4, st.z, 60, 10); rings.add(st.x, st.z, 2.6, 0xffe2a0); hubRefresh(); return; }
      if (!heroOpen(st.id)) { audio.locked(); return; }
      if (st.id === prog.hero) return;
      prog.wpnOf[prog.hero] = prog.weapon; prog.hero = st.id; prog.weapon = wpnFor(st.id); prog.recent = [st.id, ...(prog.recent || []).filter(h => h !== st.id)].slice(0, 3); saveProg(); audio.bless('titan');
      enterHub(here); fade = 0.45; spark(H.x, 1.2, H.z, 40, 9); rings.add(H.x, H.z, 2.4, 0xffe2a0);
    } else if (st.kind === 'wpn') {
      const W = WEAPONS[st.id], own = hubH.owns(st.id), ev = prog.eveil[st.id] || 0;
      if (!own) { if (prog.titan < W.cost) { audio.locked(); return; } prog.titan -= W.cost; prog.weapons[st.id] = true; prog.weapon = st.id; saveProg(); audio.buy(); enterHub(here); fade = 0.3; return; }
      if (prog.weapon !== st.id) { prog.weapon = st.id; saveProg(); audio.ui(1); enterHub(here); fade = 0.3; return; }
      if (ev >= EVEIL.length || prog.titan < EVEIL[ev]) { audio.locked(); return; }
      prog.titan -= EVEIL[ev]; prog.eveil[st.id] = ev + 1; saveProg(); audio.buy(); if (ev + 1 >= EVEIL.length) unlock('eveil'); spark(H.x, 1.4, H.z, 30, 8);
    } else if (st.kind === 'up') { const lv = heroUp()[st.id] || 0, U = UPGRADES[st.id]; if (lv >= U.cost.length || prog.dust < U.cost[lv]) { audio.locked(); return; } buy(st.id); hubRefresh(); }
    else if (st.kind === 'fv') {
      if (!prog.wins) { audio.locked(); return; }
      const P = prog.fvPick, cur = P[st.id] || 0, up = cur < FV_PER && fvTotal() < fvOpen();
      P[st.id] = up ? cur + 1 : 0; prog.fvSel = fvTotal(); saveProg(); audio.ui(up ? 1 : 0); hubRefresh();
    } else if (st.kind === 'mode') { prog.mode = { normal: 'mythe', mythe: 'histoire', histoire: 'normal' }[prog.mode || 'normal']; saveProg(); audio.bless('titan'); hubRefresh(); }
    else if (st.kind === 'codex') openBook();
    else if (st.kind === 'door') { const D = DOORS[st.id];
      if (prog.doors?.[st.id]) { if (st.id === 'releve' && relayTeam().length < 2) { audio.locked(); return; } descend(st.id); return; }
      if (doorNeed(st.id) || prog.dust < D.cost) { audio.locked(); return; }
      prog.dust -= D.cost; (prog.doors ||= {})[st.id] = true; saveProg(); audio.buy(); audio.bless('titan'); spark(st.x, 2, st.z, 80, 12); rings.add(st.x, st.z, 3, 0xffe2a0); hubRefresh(); }
    else if (st.kind === 'mast') { const m = mastOf(); if (m >= MAST_COST.length || prog.dust < MAST_COST[m]) { audio.locked(); return; }
      prog.dust -= MAST_COST[m]; prog.mast[prog.hero + ':' + wpnFor(prog.hero)] = m + 1; saveProg(); audio.buy(); spark(st.x, 1.1, st.z, 40, 9); rings.add(st.x, st.z, 1.6, 0xffb060); hubRefresh(); }
  }
  function stationInfo(st) {
    const A = t => tr(t), cost = (n, k) => k === 'd' ? gem(n) : shard(n);
    if (st.kind === 'portal') return [A('La descente'), A('Le temple se reconstruit à chaque descente'), A('Entre dans la lumière')];
    if (st.kind === 'door') { const D = DOORS[st.id], open = prog.doors?.[st.id], need = doorNeed(st.id), team = relayTeam();
      const teamTxt = st.id === 'releve' ? ' · ' + [prog.hero, ...team.map(t => t.hero)].map(h => tr(CHARS[h].nom)).join(' → ') : '', best = st.id === 'pantheon' && prog.panBest ? ' · ' + tr('record : {n} gardiens', { n: prog.panBest }) : '';
      return [A(D.nom), A(D.txt) + (open ? teamTxt + best : ''), open ? (st.id === 'releve' && team.length < 2 ? A('Choisis encore des héros aux statues') : A('Entrer')) : need || tr('Ouvrir') + ' ' + cost(D.cost, 'd')]; }
    if (st.kind === 'codex') return [A('Codex'), A('Les statues rencontrées, les reliques, les bénédictions, les tablettes et les fins'), A('Lire')];
    if (st.kind === 'mode') { const m = MODE_TXT[prog.mode || 'normal']; return [A('Les Moires') + ' · ' + A(m[0]), A(m[1]), A('Changer de difficulté')]; }
    if (st.kind === 'hero') {
      const C = CHARS[st.id], open = heroOpen(st.id), w = prog.heroWins[st.id] || 0;
      const SP = prog.story?.[st.id];
      return [A(C.nom) + ' · ' + A(C.titre), A(C.txt) + ' ' + A(C.don) + ' ' + A(FINISH[st.id] || '') + (w ? ' · ' + (w === 1 ? A('1 victoire') : tr('{n} victoires', { n: w })) : '') + (SP ? ' · ' + tr('histoire {n}/4, fins {k}/3', { n: SP.f, k: Object.keys(SP.e).length }) : ''), !open ? heroLock(st.id) : st.id === prog.hero ? A('C\'est toi') : A('Prendre ce héros')];
    }
    if (st.kind === 'wpn') {
      const W = WEAPONS[st.id], own = hubH.owns(st.id), ev = prog.eveil[st.id] || 0, eq = prog.weapon === st.id;
      const act = !own ? tr('Acheter') + ' ' + cost(W.cost) : !eq ? A('Prendre') : ev < EVEIL.length ? tr('Éveiller') + ' ' + cost(EVEIL[ev]) : A('Éveil complet');
      return [A(W.nom) + (ev ? ' · ' + tr('Éveil {n}', { n: ev }) : ''), A(W.txt), act];
    }
    if (st.kind === 'up') { const U = UPGRADES[st.id], lv = heroUp()[st.id] || 0; return [A(U.nom) + ` · ${lv}/${U.cost.length}`, A(U.txt) + ' · ' + tr('pour {h} seulement', { h: tr(CHARS[prog.hero].nom) }), lv >= U.cost.length ? A('Fini') : tr('Améliorer') + ' ' + cost(U.cost[lv], 'd')]; }
    if (st.kind === 'fv') { const c = FERVEUR[st.id], lv = hubH.fvLevel(st.id); return [A('Ferveur') + ' · ' + A(c.nom) + (lv ? ' ×' + lv : ''), A(c.txt) + ' · ' + tr('Ferveur {n} sur {m}', { n: fvTotal(), m: fvOpen() }), prog.wins ? A('Attiser ou éteindre') : A("Vaincs l'Archonte d'or pour éveiller la Ferveur")]; }
    if (st.kind === 'mast') { const m = mastOf(), W = WEAPONS[wpnFor(prog.hero)], nx = [A('Le coup final frappe 40 % plus fort.'), A('Le coup final part deux fois.'), A('Le coup final part aussi au milieu du combo.')];
      return [A('Enclume de maîtrise') + ' · ' + A(W.nom) + ` · ${m}/3`, (m ? tr('Coup final ×{k}', { k: MAST_DMG[m] }) + ' · ' : '') + (m < 3 ? A('Prochain niveau :') + ' ' + nx[m] : A('Maîtrise complète')) + ' · ' + tr('pour {h} seulement', { h: tr(CHARS[prog.hero].nom) }), m >= 3 ? A('Fini') : tr('Forger') + ' ' + cost(MAST_COST[m], 'd')]; }
    return ['', '', ''];
  }
  const hubV = new THREE.Vector3();
  function hubHud() {
    $('ruHubPurse').innerHTML = `<span>${gem(prog.dust)}</span><span>${shard(prog.titan)}</span>`;
    const tip = $('ruHubTip'); tip.hidden = !hubNear; if (!hubNear) return;
    const k = hubNear.kind + ':' + hubNear.id + ':' + prog.dust + ':' + prog.titan + ':' + prog.hero + ':' + prog.weapon + ':' + (prog.mode || '') + fvTotal();
    if (tip.dataset.k !== k) { tip.dataset.k = k; const [n, t, a] = stationInfo(hubNear); $('ruHubTipN').textContent = n; $('ruHubTipT').textContent = t; $('ruHubTipA').innerHTML = (hubNear.kind === 'portal' ? '' : key('E', 'A') + ' ') + a; }
    hubV.set(hubNear.x, 2.6, hubNear.z).project(cam); const r = view.getBoundingClientRect();
    tip.style.left = Math.max(150, Math.min(r.width - 150, (hubV.x + 1) / 2 * r.width)) + 'px'; tip.style.top = Math.max(90, (1 - hubV.y) / 2 * r.height) + 'px';
  }
  function openBook() { scr = 'book'; show('ruHubUi', false); show('ruBook', true); paintPage($('ruBookIn'), 'codex'); audio.ui(1); ($('ruBookIn').querySelector('[data-gal]') || $('ruBookX')).focus(); }
  function closeBook() { show('ruBook', false); show('ruHubUi', true); scr = 'play'; last = performance.now(); audio.ui(0); cv.focus(); }
  $('ruBookX').onclick = closeBook;
  const hubH = { doorOpen: id => !!prog.doors?.[id], up: () => heroUp(), mast: () => mastOf(), wpnFor, heroOpen, owns: w => !!prog.weapons[w] || w === CHARS[prog.hero].arme, fvLevel: i => (prog.fvPick || [])[i] || 0 };
  function togglePause() {
    if (scr === 'play') { scr = 'pause'; show('ruPause', true); $('ruQuit').textContent = tr(S?.hub ? 'Retour au titre' : 'Abandonner la descente'); paintSettings($('ruPauseSet')); paintPauseBless(); $('ruResume').focus(); }
    else if (scr === 'pause') { scr = S?.run.choice ? 'choice' : 'play'; show('ruPause', false); last = performance.now(); cv.focus(); }
  }
  $('ruAgain').onclick = primary; $('ruResume').onclick = togglePause;
  $('ruQuit').onclick = () => { show('ruPause', false); if (S?.hub) { toTitle(); return; } scr = 'play'; endRun(false, true); };
  // les réglages : le même panneau dans le menu et dans la pause
  // le plein écran : tout le jeu prend l'écran (NeoDex le permet aux plugins) ; il faut un appui pour y entrer, donc pas de retour automatique au lancement
  const fsEl = () => document.fullscreenElement;
  const fsSync = () => { view.classList.toggle('ruFs', !!fsEl()); for (const i of view.querySelectorAll('input[data-fs]')) i.checked = !!fsEl(); };
  function toggleFs() { const no = () => { fsSync(); big(tr('Plein écran refusé'), tr('Essaie F11 pour mettre NeoDex en plein écran.')); };
    try { if (fsEl()) document.exitFullscreen?.(); else { const p = (view.requestFullscreen ? view : document.documentElement).requestFullscreen?.({ navigationUI: 'hide' }); if (p?.catch) p.catch(no); else if (!p) no(); } } catch { no(); } audio.ui(1); }
  document.addEventListener('fullscreenchange', () => { fsSync(); if (scr === 'play') cv.focus(); });
  function paintSettings(box) {
    box.innerHTML = `<div class="ruQual"><span>${esc(tr('Qualité'))}</span>${['bas', 'moyen', 'haut'].map(q => `<button data-q="${q}" class="${set.q === q ? 'on' : ''}">${esc(tr({ bas: 'Basse', moyen: 'Moyenne', haut: 'Haute' }[q]))}</button>`).join('')}</div>
      <div class="ruQual"><span>${esc(tr('Musique'))}</span><input type="range" min="0" max="1" step="0.05" data-v="music" value="${set.music}"></div>
      <div class="ruQual"><span>${esc(tr('Effets'))}</span><input type="range" min="0" max="1" step="0.05" data-v="fx" value="${set.fx}"></div>
      <div class="ruQual"><label><input type="checkbox" data-fs ${fsEl() ? 'checked' : ''}> ${esc(tr('Plein écran'))} <small>(${esc(keyName(K.fs[0]))})</small></label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="shake" ${set.shake ? 'checked' : ''}> ${esc(tr("Secousses de l'image"))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="aim" ${set.aim !== false ? 'checked' : ''}> ${esc(tr('La caméra regarde vers où tu vises'))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="assist" ${set.assist !== false ? 'checked' : ''}> ${esc(tr('Visée aidée à la manette'))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="rumble" ${set.rumble !== false ? 'checked' : ''}> ${esc(tr('Vibrations de la manette'))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="cb" ${set.cb ? 'checked' : ''}> ${esc(tr('Couleurs pour daltoniens (tirs ennemis en jaune)'))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="calm" ${set.calm ? 'checked' : ''}> ${esc(tr('Moins de flashs'))}</label></div>
      <div class="ruQual"><label><input type="checkbox" data-c="bigtext" ${set.bigtext ? 'checked' : ''}> ${esc(tr('Grand texte'))}</label></div>
      <div class="ruQual ruKeysSet"><span>${esc(tr('Touches'))}</span>${KEY_ACT.map(([a, n]) => `<button data-key="${a}" title="${esc(tr(n))}"><small>${esc(tr(n))}</small> ${esc(keyName(K[a][0]))}</button>`).join('')}<button data-key="reset">${esc(tr('Par défaut'))}</button></div>`;
    box.querySelectorAll('button[data-key]').forEach(b => { b.onclick = () => {
      if (b.dataset.key === 'reset') { set.keys = {}; Object.assign(K, structuredClone(K0)); saveSet(); paintSettings(box); audio.ui(1); return; }
      b.innerHTML = esc(tr('Appuie sur une touche…')); audio.ui(1);
      const grab = e => { e.preventDefault(); e.stopPropagation(); removeEventListener('keydown', grab, true); if (e.code !== 'Escape') { K[b.dataset.key] = [e.code]; set.keys = { ...(set.keys || {}), [b.dataset.key]: e.code }; saveSet(); } paintSettings(box); box.querySelector(`[data-key="${b.dataset.key}"]`)?.focus(); };
      addEventListener('keydown', grab, true); }; });
    box.querySelectorAll('button[data-q]').forEach(b => { b.onclick = () => { set.q = b.dataset.q; saveSet(); setQuality(set.q); paintSettings(box); audio.ui(1); }; });
    box.querySelectorAll('input[data-v]').forEach(i => { i.oninput = () => { set[i.dataset.v] = +i.value; audio.setVol(set.music, set.fx); }; i.onchange = saveSet; });
    box.querySelectorAll('input[data-fs]').forEach(i => { i.onchange = () => { i.checked = !fsEl(); toggleFs(); }; });
    box.querySelectorAll('input[data-c]').forEach(i => { i.onchange = () => { set[i.dataset.c] = i.checked; saveSet(); view.classList.toggle('ruBigText', !!set.bigtext); if (i.dataset.c === 'cb') orbLook(orbBright); }; });
    box.querySelectorAll('input[type=checkbox]').forEach(i => { i.addEventListener('keydown', e => { if (e.code === 'Enter') { i.checked = !i.checked; i.onchange(); } }); });
  }
  function setQuality(q) {
    Q = QUAL[q] || QUAL.moyen; dynPR = Q.pr; load = 0; room?.setQuality?.(Q); R.shadowMap.enabled = Q.shadows; sun.shadow.mapSize.setScalar(Q.shadowSize); sun.shadow.map?.dispose(); sun.shadow.map = null;
    buildPost(); resize(true);
  }
  function big(text, sub = '') { const b = $('ruBig'); b.innerHTML = `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}`; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }

  // ---- les scènes de fin : chacune sa lumière et ce qui tombe ou monte autour du héros
  const CINE = { vraie: [0xffe2a0, 'gold'], maudite: [0x8a4aff, 'smoke'], pacte: [0xff3a2a, 'fire'], grace: [0xfff6e0, 'light'], equilibre: [0xffd59a, 'dust'],
    heritier: [0xb8c4d0, 'ash'], eclair: [0x9fd8ff, 'fall'], solitaire: [0x7a8aa0, 'still'], divin: [0xffd870, 'rise'], carnage: [0xd0c0a8, 'rubble'] };
  function cineStep(dt) {
    const c = cine, [col, kind] = CINE[c.k] || CINE.equilibre, H = S.hero, R = (a, b) => a + Math.random() * (b - a), first = c.t === 0;
    c.t += dt; if (first) { show('ruHud', false); room.bossLight(col, H.x, H.z); audio.reward(); rings.add(H.x, H.z, 5, col); }
    c.e += dt; const every = n => c.e > n && ((c.e = 0), true);
    if (kind === 'gold' || kind === 'light') { if (Math.random() < dt * 30) spark(H.x + R(-4, 4), R(4, 6), H.z + R(-4, 4), 1, 0.6, kind === 'gold' ? [1, 0.8, 0.35] : [1, 1, 0.92]); }
    else if (kind === 'smoke' || kind === 'fire' || kind === 'ash') { if (Math.random() < dt * 20) { const a = R(0, 6.3), r = R(1.2, 3); puff(H.x + Math.sin(a) * r, 0.1, H.z + Math.cos(a) * r, 2, kind === 'smoke' ? [0.35, 0.2, 0.5] : kind === 'fire' ? [0.4, 0.08, 0.05] : [0.6, 0.62, 0.66], 1.5, 0.7); if (kind === 'fire') spark(H.x + Math.sin(a) * r, 0.3, H.z + Math.cos(a) * r, 2, 3, [1, 0.4, 0.15]); } }
    else if (kind === 'fall' || kind === 'rubble') { if (Math.random() < dt * (kind === 'rubble' ? 14 : 8)) { const x = H.x + R(-6, 6), z = H.z + R(-6, 2); shards.chip(x, R(5, 7), z, 'marbre', 0, 0.01, kind === 'rubble' ? 3 : 2); puff(x, 0.2, z, 2, [0.85, 0.8, 0.72], 1, 0.5); } if (every(1.4)) addShake(0.25); }
    else if (kind === 'rise') { for (let k = 0; k < 2; k++) { const a = c.t * 4 + k * Math.PI, y = (c.t * 0.9 + k * 0.5) % 3.2; spark(H.x + Math.sin(a) * 0.9, y, H.z + Math.cos(a) * 0.9, 1, 0.3, [1, 0.88, 0.5]); } }
    else if (kind === 'dust' && Math.random() < dt * 6) puff(H.x + R(-3, 3), 0.1, H.z + R(-3, 3), 1, [0.85, 0.8, 0.72], 0.6, 0.6);
    if (kind !== 'still' && every(1.1)) rings.add(H.x, H.z, R(2.5, 4.5), col);
    if (c.t > 1.6 && !c.shown) { c.shown = true; const E = ENDINGS[c.k], el = $('ruCine'); el.querySelector('b').textContent = tr(E.nom); el.querySelector('span').textContent = tr(E.txt);
      el.querySelector('small').textContent = tr('Fin {n} sur {m}', { n: Object.keys(ENDINGS).indexOf(c.k) + 1, m: Object.keys(ENDINGS).length }); show('ruCine', true); }
    if (c.t > 9) cineEnd();
  }
  function cineEnd() { cine = null; show('ruCine', false); room.bossLight(null); }

  // ---- le menu : des onglets en haut, la page dessous à gauche, le héros dans le temple à droite, une barre d'aide en bas
  const gem = n => `<i class="ruGem"></i>${n}`, shard = n => `<i class="ruShard"></i>${n}`;
  const EVEIL = [2, 4, 7, 11, 16];
  // les icônes gravées de l'Atelier (des traits, comme sur une tablette)
  const UP_ICON = { vigueur: '<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>', tranchant: '<path d="M5 19 17 7l2-4-4 2L3 17zM8 16l-3-3M14 4l6 6"/>',
    peau: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6zM8 10l3 2-2 4M15 8l-1 4 3 2"/>', souffle: '<path d="M12 21c-4-3-6-6-6-9a6 6 0 0 1 12 0c0 3-2 6-6 9zM12 8v6M9 11h6"/>',
    agilite: '<path d="M4 15c5 0 7-8 16-9-3 3-4 8-9 10M4 15l3 4M9 16l1 4"/>', elan: '<path d="M13 2 5 14h6l-2 8 10-13h-6z"/>', bouclier: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5M12 15v5M4 12h5M15 12h5"/>',
    ambroisie: '<path d="M7 4h10l-1 6a4 4 0 0 1-8 0zM12 14v5M8 20h8"/>', faveur: '<path d="M12 3l2.5 6 6.5.5-5 4 1.5 6.5L12 16l-5.5 4L8 13.5l-5-4 6.5-.5z"/>', relance: '<path d="M4 12a8 8 0 0 1 14-5l2-2v6h-6l2-2a5 5 0 1 0 1 6"/>',
    prospecteur: '<path d="M12 3 6 9l6 12 6-12zM6 9h12M9.5 9 12 21 14.5 9"/>', heritage: '<path d="M4 20h16M6 20V9M10 20V9M14 20V9M18 20V9M3 9l9-6 9 6z"/>' };
  const NUM = ['I', 'II', 'III', 'IV', '✦', '✧', '✶'];
  const tabOf = p => view.querySelector(`.ruTab[data-p="${p}"]`);
  const firstIn = () => $('ruPage').querySelector('[data-first]:not(:disabled)') || $('ruPage').querySelector('button:not(:disabled),input');
  view.querySelectorAll('.ruTab').forEach(b => {
    b.addEventListener('focus', () => setPage(b.dataset.p));
    b.onclick = () => { setPage(b.dataset.p); firstIn()?.focus(); };
  });
  let hoverB = null;
  view.addEventListener('pointerover', e => { const b = e.target.closest?.('button,.ruTab'); if (b && b !== hoverB && (scr === 'title' || scr === 'pause' || scr === 'choice' || scr === 'end')) { hoverB = b; if (!b.disabled) audio.ui(0); } });
  function setPage(p) { if (page === p) return; page = p; audio.tab(); paintPage(); }
  function tabStep(d) { page = TABS[(TABS.indexOf(page) + d + TABS.length) % TABS.length]; audio.tab(); paintPage(); (firstIn() || tabOf(page)).focus(); }
  // ---- la galerie (0.10) : les statues rencontrées, à regarder sous tous les angles, dans la salle du menu
  let gal = null;
  const galList = () => Object.keys(FOES).filter(k => prog.seen[k] != null);
  function openGal(k) {
    closeGal(true); if (scr === 'book') show('ruBook', false); if (hero) { hero.root.visible = false; hero.scarf.mesh.visible = false; }
    const T = FOES[k], f = makeFoe(k, 7.3, false, null); f.ph = 0; scene.add(f.root); f.root.position.set(0, 0, 1.5);
    f.mat.userData.u.uRim.value.setHex(0xffe0a0).multiplyScalar(0.25);
    const box = new THREE.Box3().setFromObject(f.root), hgt = Math.max(1.2, box.max.y - box.min.y), wid = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
    // le socle : un tambour de marbre cerclé d'or, la statue posée dessus
    const ped = new THREE.Group(), pr = Math.max(0.7, T.r * 1.5), pm = new THREE.Mesh(new THREE.CylinderGeometry(pr, pr * 1.06, 0.3, 40), stoneMat('marbre', { seed: 21 })), pg = new THREE.Mesh(new THREE.TorusGeometry(pr * 1.03, 0.025, 8, 48), goldMat());
    pm.position.y = 0.15; pm.receiveShadow = pm.castShadow = true; pg.rotation.x = Math.PI / 2; pg.position.y = 0.3; ped.add(pm, pg); ped.position.set(0, 0, 1.5); scene.add(ped); f.root.position.y = 0.3;
    gal = { k, f, ped, hgt, d: Math.max(4.2, hgt * 2.2, wid * 2.1), spin: 0.6, zoom: 1, drag: null, F: { type: k, id: 3, st: 'move', t: 0, phase: 1, atk: 0, face: 0, vx: 0, vz: 0, hp: 1, max: 1 } };
    if (menuHero) { menuHero.root.visible = false; menuHero.scarf.mesh.visible = false; }
    $('ruGalK').textContent = tr(T.boss ? (T.final ? 'Gardien final' : 'Gardien') : T.home ? 'Parente' : 'Créature');
    $('ruGalN').textContent = tr(T.nom); $('ruGalL').textContent = tr(T.lore) + (T.lore2 ? ' ' + tr(T.lore2) : '');
    $('ruGalS').textContent = tr(T.boss ? '{n} fois vaincu' : '{n} brisées', { n: prog.seen[k] }) + (T.hp ? ' · ' + tr('{n} points de vie', { n: T.hp }) : '');
    $('ruTitle').classList.add('galOn'); show('ruGal', true); audio.ui(1); $('ruGalX').focus();
  }
  function closeGal(quiet) {
    if (!gal) return; scene.remove(gal.f.root); scene.remove(gal.ped); gal = null; camHold = null;
    if (hero) { hero.root.visible = true; hero.scarf.mesh.visible = true; }
    if (menuHero) { menuHero.root.visible = true; menuHero.scarf.mesh.visible = true; }
    $('ruTitle').classList.remove('galOn'); show('ruGal', false);
    if (scr === 'book') { show('ruBook', true); if (!quiet) { audio.ui(0); $('ruBookIn').querySelector('[data-gal]')?.focus(); } return; }   // ouverte depuis le livre du sanctuaire : on y revient
    if (!quiet) { audio.ui(0); $('ruPage').querySelector('[data-gal]')?.focus(); }
  }
  const galStep = n => { const L = galList(), i = L.indexOf(gal.k); openGal(L[(i + n + L.length) % L.length]); };
  function galUpdate(dt) {
    const g = gal, T = FOES[g.k];
    if (!g.drag) g.spin += dt * 0.25;   // elle tourne seule tant qu'on ne la tient pas
    g.f.root.rotation.y = g.spin; g.f.ph += dt * 0.6;
    try { applyPose(g.f, foePose(g.F, T, tick, 0, g.f.ph), Math.min(1, dt * 8)); } catch {}
    if (g.f.halo) g.f.halo.rotation[g.f.haloAxis || 'z'] = tick * 0.6;
    const d = g.d * g.zoom, y = 0.3 + g.hgt * 0.5, side = view.clientWidth > 900 ? d * 0.24 : 0;   // la statue à droite, la fiche à gauche
    camHold = [new THREE.Vector3(-side, y + d * 0.16, 1.5 + d), new THREE.Vector3(-side, y - 0.1, 1.5)];
    if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
  }
  $('ruGalX').onclick = () => closeGal(); $('ruGalP').onclick = () => galStep(-1); $('ruGalNx').onclick = () => galStep(1);
  $('ruGal').addEventListener('keydown', e => { if (e.code === 'ArrowLeft') galStep(-1); else if (e.code === 'ArrowRight') galStep(1); else if (e.code === 'Escape') closeGal(); else return; e.preventDefault(); e.stopPropagation(); });   // Échap ferme la statue, pas le livre derrière
  cv.addEventListener('pointerdown', e => { if (gal) { gal.drag = { x: e.clientX, s: gal.spin }; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (gal?.drag) gal.spin = gal.drag.s + (e.clientX - gal.drag.x) * 0.012; });
  cv.addEventListener('pointerup', () => { if (gal) gal.drag = null; });
  cv.addEventListener('wheel', e => { if (gal) { gal.zoom = Math.max(0.6, Math.min(1.6, gal.zoom * (e.deltaY > 0 ? 1.08 : 0.93))); e.preventDefault(); } }, { passive: false });
  function menuBack() {   // B ou Échap : de la page à son onglet, puis à « Jouer » ; en pause, reprendre
    if (scr === 'pause') { togglePause(); return; }
    if (gal) { closeGal(); return; }
    if (scr === 'book') { closeBook(); return; }
    if (scr !== 'title') return;
    const a = document.activeElement;
    if (a && $('ruPage').contains(a)) { tabOf(page).focus(); audio.ui(0); }
    else if (page !== 'jouer') { page = 'jouer'; paintPage(); tabOf('jouer').focus(); audio.ui(0); }
  }
  // les portes finales : les Abysses après la première victoire, le Ciel brisé après le Cœur, la Faille après les deux
  const finalOpen = i => i === 4 ? prog.wins > 0 : i === 5 ? !!prog.bosses.coeur : !!(prog.bosses.coeur && prog.bosses.astre);
  function paintMenu() {
    $('ruPurse').innerHTML = `<span title="${esc(tr("poussière d'or"))}">${gem(prog.dust)}</span><span title="${esc(tr('éclats de titan'))}">${shard(prog.titan)}</span>`;
    paintPage();
  }
  function paintPage(P = $('ruPage'), pg = page) {   // P : la page du titre, ou le livre du Codex dans le sanctuaire
    if (P.id === 'ruPage') { view.querySelectorAll('.ruTab').forEach(b => b.classList.toggle('on', b.dataset.p === pg)); $('ruTitle').dataset.page = pg; }
    let h = '';
    if (!heroOpen(prog.hero)) { prog.hero = 'ilias'; prog.weapon = wpnFor('ilias'); }
    if (pg === 'jouer') {   // l'accueil, sobre : ni héros ni progression (tout ça se voit dans le sanctuaire)
      h = `<div class="ruPlay ruSober">
        <h2 class="ruSoberT">${esc(tr('Rupture'))}</h2>
        <p class="ruKicker">${esc(tr('Le temple se reconstruit à chaque descente'))}</p>
        <button class="ruGoB" id="ruGo" data-first>${esc(tr('Entrer dans le sanctuaire'))}<span class="pad">${pad1('A')}</span></button>
      </div>`;
    } else if (pg === 'codex') {
      const known = Object.keys(prog.seen).filter(k => prog.seen[k] != null).length, total = Object.keys(FOES).length + VARIABLE.length * AFFIX_IDS.length;
      h = `<div class="ruPanel"><h3>${esc(tr('Codex'))}</h3><p class="ruHint">${esc(tr('{n} statues sur {m} rencontrées', { n: known, m: total }))} · ${esc(tr('chaque créature existe en sept variantes'))}</p><div class="ruCodex">` +
        Object.entries(FOES).map(([k, T]) => prog.seen[k] != null ? `<div class="${T.boss ? 'boss' : ''}${T.final ? ' fin' : ''}" data-gal="${k}" tabindex="0" role="button" title="${esc(tr('Voir la statue'))}"><b>${esc(tr(T.nom))}</b><em>${esc(tr(T.boss ? '{n} fois vaincu' : '{n} brisées', { n: prog.seen[k] }))}</em><span>${esc(tr(T.lore))}${T.lore2 ? ' ' + esc(tr(T.lore2)) : ''}</span>${VARIABLE.includes(k) ? `<i class="ruAff">${AFFIX_IDS.map(a => `<u title="${prog.seen[k + ':' + a] != null ? esc(tr(AFFIXES[a][T.fem ? 'f' : 'm'], { n: tr(T.nom) }) + ' — ' + tr(AFFIXES[a].txt)) : '???'}" style="--c:#${AFFIXES[a].vein.toString(16).padStart(6, '0')}" class="${prog.seen[k + ':' + a] != null ? 'on' : ''}"></u>`).join('')}</i>` : ''}</div>` : `<div class="no${T.final ? ' fin' : ''}"><b>???</b></div>`).join('') +
        `</div>` + relicCodex() +
        `<h3>${esc(tr('Bénédictions'))}</h3><div class="ruCodexB">` +
        Object.entries(GODS).map(([g, G]) => `<p style="--g:${G.color}"><b>${esc(tr(G.titre))}</b> ${Object.keys(BLESS).filter(id => BLESS[id].god === g).map(id => prog.bseen[id] ? esc(tr(BLESS[id].nom)) : '???').join(' · ')}</p>`).join('') + '</div>' +
        `<h3>${esc(tr('Tablettes'))}</h3><p class="ruHint">${esc(tr('{n} tablettes sur {m} : elles sont cachées contre les murs de certaines salles', { n: Object.keys(prog.tabs || {}).length, m: TABLETS.length }))}</p><div class="ruTabl">` +
        TABLETS.map((T, i) => prog.tabs?.[i] ? `<div><b>${['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'][i]} · ${esc(tr(T.nom))}</b><span>${esc(tr(T.txt))}</span></div>` : `<div class="lock"><b>???</b></div>`).join('') + '</div>' +
        `<h3>${esc(tr('Histoires'))}</h3><div class="ruTabl">` + Object.keys(CHARS).map(h => { const SP = prog.story?.[h]; return SP ? `<div><b>${esc(tr(CHARS[h].nom))}</b>${STORY[h].f.slice(0, SP.f).map(t => `<span>${esc(tr(t))}</span>`).join('')}${Object.keys(SP.e).map(i => `<span><i>${esc(tr(STORY_CHOICES[i]))} :</i> ${esc(tr(STORY[h].e[i]))}</span>`).join('')}</div>` : `<div class="lock"><b>${esc(tr(CHARS[h].nom))} · ???</b></div>`; }).join('') + '</div>' +
        `<h3>${esc(tr('Fins'))}</h3><div class="ruTabl">` + Object.entries(ENDINGS).map(([k, E]) => prog.endings?.[k] ? `<div class="e-${k}"><b>${esc(tr(E.nom))}</b><span>${esc(tr(E.txt))}</span></div>` : `<div class="lock"><b>???</b></div>`).join('') + '</div></div>';
    } else if (pg === 'reglages') {
      h = `<div class="ruPanel"><h3>${esc(tr('Réglages'))}</h3><div class="ruSet" id="ruMenuSet"></div>
        <h3>${esc(tr('Commandes'))}</h3>
        <div class="ruKeys">
          <div>${key('Z Q S D', 'LS')} ${esc(tr('se déplacer'))}</div><div>${key('Clic gauche', 'X')} ${esc(tr('frapper (coups enchaînés)'))}</div>
          <div>${key('Clic droit', 'Y')} ${esc(tr('lancer le bouclier'))}</div><div>${key('Espace', 'A')} ${esc(tr('esquiver ; frapper juste après donne une frappe d\'élan'))}</div>
          <div>${key('Maj', 'LT')} ${esc(tr('parer, juste avant le coup'))}</div><div>${key('Échap', 'Start')} ${esc(tr('pause'))}</div>
          <div class="pad">${pad1('RS')} ${esc(tr('viser (sinon la visée aide le stick gauche)'))}</div><div class="pad">${pad1('RT')}${pad1('RB')}${pad1('LB')} ${esc(tr('frapper, bouclier, parer'))}</div>
        </div></div>`;
    }
    P.innerHTML = h;
    if (pg === 'reglages') paintSettings($('ruMenuSet'));
    $('ruGo') && ($('ruGo').onclick = primary);
    P.querySelectorAll('[data-gal]').forEach(b => { b.onclick = () => openGal(b.dataset.gal); b.onkeydown = e => { if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); openGal(b.dataset.gal); } }; });
    setMenuHero();
  }
  // après un achat la page est redessinée : on rend le focus au même bouton (clavier, manette)
  function refocus(b) { const sel = [...b.attributes].filter(a => a.name.startsWith('data-') && a.name !== 'data-first').map(a => "[" + a.name + "=\"" + a.value + "\"]").join(''); paintMenu(); ($('ruPage').querySelector('button' + sel + ':not(:disabled)') || firstIn() || tabOf(page))?.focus(); }
  function buy(id) {
    const U = UPGRADES[id], up = heroUp(), lv = up[id] || 0, cost = U.cost[lv];
    if (lv >= U.cost.length || prog.dust < cost) return;
    prog.dust -= cost; up[id] = lv + 1; saveProg(); audio.start(); audio.buy(); unlock('artisan');
    if (Object.entries(UPGRADES).every(([k, u]) => (up[k] || 0) >= u.cost.length)) unlock('atelier-complet');
  }
  // le héros du menu, au centre du temple, avec l'arme choisie (sur la page Héros : celui qu'on regarde)
  function setMenuHero(who = prog.hero) {
    if (menuHero) { scene.remove(menuHero.root); scene.remove(menuHero.scarf.mesh); menuHero = null; }   // l'accueil sobre : plus de héros au centre
  }
  // le clavier et la manette dans les menus : on va au bouton le plus proche dans la direction voulue
  function menuMove(dir) {
    const box = { title: 'ruTitle', pause: 'ruPause', end: 'ruEnd', choice: 'ruChoice' }[scr]; if (!box) return;
    const L = [...$(box).querySelectorAll('button:not(:disabled),input')].filter(e => e.offsetParent);
    if (!L.length) return;
    const a = document.activeElement;
    if (!L.includes(a)) { (L.find(e => e.dataset.first != null) || L[0]).focus(); return; }
    if (a.type === 'range' && (dir === 'left' || dir === 'right')) { a.value = +a.value + (dir === 'right' ? 0.05 : -0.05); a.oninput?.(); a.onchange?.(); return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let best = null, bs = Infinity;
    for (const e of L) {
      if (e === a) continue;
      const q = e.getBoundingClientRect(), x = q.left + q.width / 2 - cx, y = q.top + q.height / 2 - cy;
      const [m, o] = dir === 'right' ? [x, y] : dir === 'left' ? [-x, y] : dir === 'down' ? [y, x] : [-y, x];
      if (m <= 4) continue;
      const sc = m + Math.abs(o) * 2.2; if (sc < bs) { bs = sc; best = e; }
    }
    if (best?.classList.contains('ruTab') && !a.classList.contains('ruTab')) best = tabOf(page);   // remonter de la page : on retrouve son onglet
    if (best) { best.focus(); best.scrollIntoView?.({ block: 'nearest' }); audio.ui(0); }
  }
  view.addEventListener('keydown', e => {
    if (scr === 'play' || e.target === cv && scr !== 'title') return;
    setPad(false);
    if (K.fs.includes(e.code) && !e.repeat && e.target !== cv && e.target.tagName !== 'INPUT' && !view.querySelector('[data-key]')?.textContent.includes('…')) { toggleFs(); return; }
    const d = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.code];
    if (d && !(e.target.type === 'range' && (d === 'left' || d === 'right'))) { e.preventDefault(); menuMove(d); }
    if (e.code === 'Tab' && scr === 'title') { e.preventDefault(); tabStep(e.shiftKey ? -1 : 1); }
    if (e.code === 'Escape' && e.target !== cv) menuBack();
  });

  // ---- les bénédictions : le choix (la partie est figée), le rappel dans le coin, la liste en pause
  const blessText = (id, lvl) => tr(BLESS[id].txt, { v: BLESS[id].v[lvl - 1] });
  // les mots d'état en couleur, expliqués au survol (le texte est déjà échappé ; un seul passage pour ne pas toucher aux balises posées)
  const KW = [['eau', 'trempée?s?|trempe(?:nt)?|soak(?:ed|s)?', 'Trempée : elle ralentit et part plus loin quand on la frappe.'],
    ['sang', 'saign\\p{L}*|bleed\\p{L}*', 'Elle perd de la vie chaque seconde, deux fois plus si elle bouge.'],
    ['temps', 'ralentie?s?|slowed', 'Ralentie : elle bouge et attaque un tiers moins vite.'],
    ['givre', 'gel\\p{L}*|gèle\\p{L}*|givres?|frozen|freez\\p{L}*|frost', 'Le givre ralentit ; à 5 givres, la statue gèle et ne bouge plus.'],
    ['feu', 'brûl\\p{L}*|enflamm\\p{L}*|burn\\p{L}*', 'Elle brûle : des dégâts chaque seconde pendant 3 s.'],
    ['or', 'étourdi\\p{L}*|assomm\\p{L}*|stun\\p{L}*', 'Étourdie : elle ne fait plus rien un moment et prend 50 % de dégâts en plus.'],
    ['pierre', 'armure de pierre|stone armor', 'Elle arrête un coup entier, puis se brise.']];
  const KW_RE = new RegExp('(?<!\\p{L})(?:' + KW.map(k => '(' + k[1] + ')').join('|') + ')(?!\\p{L})', 'giu');
  const kwHtml = t => esc(t).replace(KW_RE, (m, ...g) => { const k = KW[g.findIndex(x => x !== undefined)]; return `<u class="kw k-${k[0]}" title="${esc(tr(k[2]))}">${m}</u>`; });
  function showChoice() {
    const C = S.run.choice, PT = { maudit: ['Les reliques maudites', '#c08aff', 'Très fortes, mais chacune a son prix.'], diable: ['Le pacte du diable', '#ff4a3a', 'Chaque relique se paie avec de la vie maximum. Signer ferme les portes de l\'ange.'], ange: ['L\'autel de l\'ange', '#bfe4ff', 'Une relique de lumière, offerte.'], boutique: ['La boutique de Charon', '#ffcf6a', 'Paie avec la poussière d\'or de la descente ({d} sur toi)'] }[C.pool];
    const G = C.relic ? { titre: PT ? PT[0] : 'Une relique du temple', color: PT ? PT[1] : '#ffd24a' } : GODS[C.god];
    if (C.relic) {   // une relique : deux objets au choix (ou plus), sans relance ; au diable, à l'ange et à la boutique on peut partir sans rien
      $('ruChoiceT').textContent = tr(G.titre); $('ruChoiceT').style.color = G.color; $('ruChoiceS').textContent = PT ? tr(PT[2], { d: S.run.dust }) : tr('Choisis une relique : elle reste jusqu\'à la fin de la descente');
      const price = R => R.pool === 'diable' ? tr('Coûte {n} points de vie maximum', { n: R.cost }) : R.pool === 'boutique' ? tr('Coûte {n} poussière', { n: Math.round(R.cost * (S.run.relics.obole ? 0.75 : 1)) }) : tr('Relique');
      $('ruCards').innerHTML = C.opts.map((o, i) => o.skip ? `<button class="ruCard r3 ruRelic ruSkip" data-i="${i}" style="--g:#9a9a9a"><kbd>${i + 1}</kbd><b>${esc(tr('Partir'))}</b><em>${esc(tr('Ne rien prendre'))}</em><span>${esc(tr('Garde ta vie et ta poussière.'))}</span></button>`
        : `<button class="ruCard r3 ruRelic ${RELICS[o.relic].pool ? 'p-' + RELICS[o.relic].pool : ''}" data-i="${i}" style="--g:${G.color}"><kbd>${i + 1}</kbd><i class="ruRelicI"></i><b>${esc(tr(RELICS[o.relic].nom))}</b><em>${esc(price(RELICS[o.relic]))}</em><span>${esc(tr(RELICS[o.relic].txt))}</span></button>`).join('');
      $('ruCards').querySelectorAll('.ruCard').forEach(b => { b.onclick = () => pickBless(+b.dataset.i); }); dealCards();
      $('ruReroll').hidden = true;
      $('ruBig').classList.remove('on'); scr = 'choice'; show('ruChoice', true); prevB = { atk: true, spc: true, dodge: true, parry: true }; choiceT = performance.now();
      $('ruCards').querySelector('.ruCard')?.focus(); return;
    }
    $('ruChoiceT').textContent = tr(G.titre); $('ruChoiceT').style.color = G.color; $('ruChoiceS').textContent = tr('Choisis une bénédiction');
    $('ruCards').innerHTML = C.opts.map((o, i) => { const B = BLESS[o.id], tag = B.meta ? tr('Métamorphose') : B.duo ? tr('Duo : {a} et {b}', { a: tr(GODS[B.duo[0]].nom), b: tr(GODS[B.duo[1]].nom) }) : B.leg && !o.up ? tr('Légendaire') : o.up ? tr('Renforcée : niveau {n}', { n: ROMAN[o.lvl] }) : tr(RARITY[o.lvl]);
      const old = o.replaces && S.run.bless[o.replaces], rep = o.replaces ? `<p class="ruRep">${esc(tr('Remplace {b}', { b: tr(BLESS[o.replaces].nom) + (old && !BLESS[o.replaces].meta ? ' ' + ROMAN[old] : '') }))}${old ? `<small>${kwHtml(blessText(o.replaces, old))}</small>` : ''}</p>`
        : o.up && !B.meta ? `<p class="ruRep up">${esc(tr('Avant : {a} → maintenant {b}', { a: B.v[o.lvl - 2], b: B.v[o.lvl - 1] }))}</p>` : '';
      const slot = B.slot ? `<p class="ruSlot">${esc(tr({ atk: 'Frappe', spc: SPECIALS[S.run.C.spc].nom, dodge: 'Esquive', parry: 'Parade' }[B.slot]))}</p>` : '';
      const g2 = B.duo ? GODS[B.duo[1]].color : G.color, gc = B.duo ? GODS[B.duo[0]].color : G.color;
      return `<button class="ruCard r${o.lvl}${B.duo ? ' duo' : ''}${B.leg || B.meta ? ' leg' : ''}${B.meta ? ' meta' : ''}" data-i="${i}" style="--g:${gc};--g2:${g2}"><kbd>${i + 1}</kbd>${slot}<b>${esc(tr(B.nom))}${B.duo || B.meta ? '' : ' ' + ROMAN[o.lvl]}</b><em>${esc(tag)}</em><span>${kwHtml(blessText(o.id, o.lvl))}</span>${rep}</button>`; }).join('');
    $('ruCards').querySelectorAll('.ruCard').forEach(b => { b.onclick = () => pickBless(+b.dataset.i); }); dealCards();
    const rr = $('ruReroll'); rr.hidden = !(S.run.rerolls > 0); rr.textContent = tr('Relancer ({n})', { n: S.run.rerolls });
    rr.onclick = () => { if (reroll(S)) { audio.ui(1); showChoice(); } };
    $('ruBig').classList.remove('on'); scr = 'choice'; show('ruChoice', true); prevB = { atk: true, spc: true, dodge: true, parry: true }; choiceT = performance.now();
    $('ruCards').querySelector('.ruCard')?.focus();
  }
  // ---- les cartes (0.10) : elles arrivent face cachée et se retournent l'une après l'autre, penchent sous la souris avec un reflet, et la carte prise s'envole vers le haut
  let hoverT = 0;
  // le survol des boutons du menu tinte à peine (une fois par bouton, pas plus d'une fois toutes les 70 ms)
  view.addEventListener('pointerover', e => { const b = e.target.closest?.('.ruMenu button, .ruGal button, .ruCodex [data-gal]'); if (!b || b === e.relatedTarget?.closest?.('button,[data-gal]')) return; const n = performance.now(); if (n - hoverT > 70) { hoverT = n; audio.hover(); } });
  function dealCards() {
    const L = [...$('ruCards').querySelectorAll('.ruCard')];
    L.forEach((b, i) => { b.style.setProperty('--i', i); b.classList.remove('dealt'); void b.offsetWidth; b.classList.add('dealt'); audio.deal(i);
      b.onpointermove = e => { const r = b.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        b.style.setProperty('--ry', (x * 14).toFixed(1) + 'deg'); b.style.setProperty('--rx', (-y * 12).toFixed(1) + 'deg'); b.style.setProperty('--mx', ((x + 0.5) * 100).toFixed(0) + '%'); };
      b.onpointerleave = () => { b.style.removeProperty('--rx'); b.style.removeProperty('--ry'); };
      b.onpointerenter = b.onfocus = () => { const n = performance.now(); if (n - hoverT > 70 && n - choiceT > 500) { hoverT = n; audio.hover(); } }; });
  }
  function flyCard(i) {
    const b = $('ruCards').children[i]; if (!b) return;
    const r = b.getBoundingClientRect(), v = view.getBoundingClientRect(), c = b.cloneNode(true);
    c.className = b.className.replace('dealt', '') + ' ruCardFly'; c.removeAttribute('id'); c.style.cssText += `;left:${r.left - v.left}px;top:${r.top - v.top}px;width:${r.width}px;height:${r.height}px`;
    view.querySelector('.ruWrap').appendChild(c); audio.fly(); c.addEventListener('animationend', () => c.remove(), { once: true }); setTimeout(() => c.remove(), 1200);
  }
  function pickBless(i) {
    if (scr !== 'choice' || !S?.run.choice?.opts[i]) return;
    const C = S.run.choice, god = C.god, o = C.opts[i]; flyCard(i); choose(S, i); onEvents(); if (C.relic) audio.buy(); else audio.bless(god); show('ruChoice', false); scr = 'play'; paintBless(); cv.focus();
    if (C.relic) { if (o.relic) { prog.rseen[o.relic] = 1; if (RELICS[o.relic].pool === 'diable') { unlock('pacte'); prog.devils = (prog.devils || 0) + 1; } if (RELICS[o.relic].pool === 'ange') { unlock('ange'); prog.angels = (prog.angels || 0) + 1; } if (RELICS[o.relic].fam) unlock('familier'); if (RELICS[o.relic].pool === 'maudit') unlock('maudit'); } if (Object.keys(S.run.relics).length >= 6) unlock('reliques'); return; }
    const id = o.id; prog.bseen[id] = 1;
    if (Object.keys(GODS).some(g => Object.keys(S.run.bless).filter(b => BLESS[b].god === g).length >= 4)) unlock('elu');
  }
  function paintBless() {
    if (!S) return;
    const meta = Object.keys(S.run.bless).find(id => BLESS[id].meta);   // la métamorphose se voit : le héros prend la lueur de son dieu
    if (hero && meta && hero.meta !== meta) { hero.meta = meta; hero.mat.userData.u.uRim.value.set(GODS[BLESS[meta].god].color).multiplyScalar(1.3); heroRM.color.set(GODS[BLESS[meta].god].color); if (S.hero) { rings.add(S.hero.x, S.hero.z, 3, 0xffffff); spark(S.hero.x, 1.2, S.hero.z, 40, 9); } big(tr(BLESS[meta].nom)); }
    $('ruBless').innerHTML = Object.entries(S.run.bless).map(([id, l]) => `<span style="--g:${GODS[BLESS[id].god].color}" title="${esc(blessText(id, l))}">${esc(tr(BLESS[id].nom))} ${BLESS[id].meta ? '' : ROMAN[l]}</span>`).join('') +
      Object.keys(S.run.relics).map(id => `<span class="ruRelicS" style="--g:#ffd24a" title="${esc(tr(RELICS[id].txt))}">${esc(tr(RELICS[id].nom))}</span>`).join('');
  }
  function paintPauseBless() {
    const L = S ? Object.entries(S.run.bless) : [];
    const sum = S && !S.hub ? `<p class="ruPauseSum">${esc(tr('{t} de descente · salle {r} · {k} statues brisées · {h} coups reçus · {d} de poussière', { t: Math.floor(S.f / HZ / 60) + ' min ' + String(Math.round(S.f / HZ) % 60).padStart(2, '0'), r: S.run.rooms + 1, k: S.run.kills, h: S.stats.hitsTaken, d: S.run.dust }))}</p>` : '';
    $('ruPauseBless').innerHTML = sum + (L.length ? L.map(([id, l]) => `<p style="--g:${GODS[BLESS[id].god].color}"><b>${esc(tr(BLESS[id].nom))} ${BLESS[id].meta ? '' : ROMAN[l]}</b> ${kwHtml(blessText(id, l))}</p>`).join('') : '') +
      (S ? Object.keys(S.run.relics).map(id => `<p style="--g:#ffd24a"><b>${esc(tr(RELICS[id].nom))}</b> ${esc(tr(RELICS[id].txt))}</p>`).join('') : '');
  }

  // ---- la fin d'une descente : la poussière rapportée à l'Atelier, les records, les succès
  // la fin de descente : le nouveau chapitre, puis après une victoire le choix de la fin du héros
  function storyEnd(h, f0, f1, won) {
    const box = $('ruStory'), St = STORY[h]; if (!St) { box.hidden = true; return; }
    let html = f1 > f0 ? `<p><em>${esc(tr(CHARS[h].nom))} · ${esc(tr('chapitre {n} sur {m}', { n: f1, m: St.f.length }))}</em>${esc(tr(St.f[f1 - 1]))}</p>` : '';
    if (won) html += `<div class="ruStoryC"><b>${esc(tr('Comment finit son histoire ?'))}</b>${STORY_CHOICES.map((c, i) => `<button data-end="${i}" class="${prog.story[h].e[i] ? 'seen' : ''}">${esc(tr(c))}</button>`).join('')}</div>`;
    box.innerHTML = html; box.hidden = !html;
    box.querySelectorAll('button[data-end]').forEach(b => { b.onclick = () => { const i = +b.dataset.end; prog.story[h].e[i] = 1; saveProg(); audio.bless('titan'); box.querySelector('.ruStoryC').outerHTML = `<p class="ruStoryE"><em>${esc(tr('Fin {n} sur {m}', { n: Object.keys(prog.story[h].e).length, m: 3 }))}</em>${esc(tr(St.e[i]))}</p>`; $('ruAgain').focus(); }; });
  }
  function endRun(won, quit) {
    if (!S || S.__ended || S.hub) return; S.__ended = true;
    const heroesBefore = Object.keys(CHARS).filter(heroOpen), firstWin = won && !prog.wins;   // pour dire ce que cette descente a ouvert
    if (quit && !S.lost) { S.lost = true; S.hero.st = 'dead'; S.hero.t = 0; }
    const run = S.run, gain = runDust(S), sec = Math.round(S.f / HZ), cleared = S.room.phase !== 'fight' || won;
    const depth = dep(S) * 10 + run.room + (cleared ? 1 : 0);   // les salles franchies (10 par étage, gardien compris)
    prog.dust += gain; prog.titan += run.titan; prog.kills += S.stats.kills; prog.perfectAll = (prog.perfectAll || 0) + S.stats.perfect; prog.deepest = Math.max(prog.deepest || 0, depth);
    for (const [k, n] of Object.entries(S.stats.byType)) prog.seen[k] = (prog.seen[k] || 0) + n;
    for (const b of S.stats.bosses) prog.bosses[b] = (prog.bosses[b] || 0) + 1;
    if (won) { prog.wins++; prog.fv[run.weapon] = Math.max(prog.fv[run.weapon] ?? -1, run.ferveur); prog.heroWins[run.hero] = (prog.heroWins[run.hero] || 0) + 1; }
    if (won && (!prog.bestTime || sec < prog.bestTime)) prog.bestTime = sec;
    // l'histoire du héros : un chapitre par étape franchie (première descente, un gardien, la profondeur III, la victoire)
    const SP = (prog.story ||= {})[run.hero] ||= { f: 0, e: {} }, f0 = SP.f;
    SP.f = Math.max(SP.f, 1 + (S.stats.bosses.length ? 1 : 0) + (dep(S) >= 3 ? 1 : 0) + (won ? 1 : 0));
    storyEnd(run.hero, f0, SP.f, won);
    prog.best = Math.max(prog.best, depth);
    saveProg();
    record('salles', prog.deepest); if (won) { record('victoire', sec); record('ferveur', Math.max(...Object.values(prog.fv))); }
    const bs = S.stats.bosses;
    if (S.room.kind === 'boss' && dep(S) === 0) unlock('seuil');
    if (bs.includes('gardienne')) unlock('gardienne');
    if (bs.includes('veilleur')) unlock('veilleur');
    if (bs.includes('reine')) unlock('reine');
    if (bs.includes('archonte')) unlock('archonte');
    if (bs.includes('coeur')) unlock('coeur');
    if (bs.includes('astre')) unlock('astre');
    if (bs.includes('neant')) unlock('neant');
    if (prog.bosses.coeur && prog.bosses.astre && prog.bosses.neant) unlock('trinite');
    if (won && run.hero === 'nerea') unlock('nerea');
    if (won && run.hero === 'thoros') unlock('thoros');
    if (won && run.weapon === 'lance') unlock('lance');
    if (won && run.weapon === 'marteau') unlock('marteau');
    if (won && ['arc', 'fouet', 'cestes', 'trident'].includes(run.weapon)) unlock(run.weapon);
    if (won && run.ferveur >= 4) unlock('ferveur-4');
    if (won && run.ferveur >= 16) unlock('ferveur-16');
    if (won && run.ferveur >= FERVEUR_MAX) unlock('ferveur-32');
    if (Object.keys(FOES).every(k => prog.seen[k])) unlock('codex');
    if (Object.keys(prog.seen).filter(k => k.includes(':')).length >= 50) unlock('variantes');
    if (Object.keys(FOES).filter(k => FOES[k].boss && !FOES[k].final && prog.seen[k]).length >= 8) unlock('gardiens');
    if (prog.kills >= 500) unlock('briseur');
    if (prog.kills >= 10000) unlock('legende');
    endT = quit ? 2.2 : 0.001;
    const fl = FLOORS[run.floor];
    const fin = [...bs].reverse().find(b => FINAL_TXT[b]);
    $('ruEndT').textContent = won ? tr(fin ? FINAL_TXT[fin] : 'Le temple est vaincu') : tr('Brisé');
    const cursed = Object.keys(run.relics).filter(id => RELICS[id].pool === 'maudit').length, angel = Object.keys(run.relics).some(id => RELICS[id].pool === 'ange');
    // 0.10 : cinq fins de plus ; l'ordre dit laquelle l'emporte quand plusieurs sont vraies
    const nRel = Object.keys(run.relics).length, meta = Object.keys(run.bless).some(id => BLESS[id]?.meta);
    if (run.pan) prog.panBest = Math.max(prog.panBest || 0, run.pan.i);   // le Panthéon garde son record, sans donner de fin
    const ending = !won || run.pan ? null : bs.includes('sculpteur') ? 'vraie' : CHARS[run.hero]?.unlock?.dust ? 'heritier' : S.f < 15 * 60 * HZ ? 'eclair' : nRel <= 2 ? 'solitaire'
      : cursed >= 2 ? 'maudite' : run.devil ? 'pacte' : angel ? 'grace' : meta ? 'divin' : run.kills >= 400 ? 'carnage' : 'equilibre';
    if (ending) (prog.endings ||= {})[ending] = (prog.endings[ending] || 0) + 1;
    if (ending && !quit) cine = { k: ending, t: 0, e: 0 };   // la fin se joue d'abord en scène, la fiche vient après
    $('ruEndS').textContent = tr('{f} · salle {n} · {k} statues brisées · {p} parades · {s} s', { f: tr(fl.nom), n: Math.min(run.room + 1, floorOf(run.floor).rooms + 2), k: S.stats.kills, p: S.stats.parries, s: sec });
    { const st = S.stats, killer = st.lastHit && FOES[st.lastHit] ? tr(FOES[st.lastHit].nom) : null, cell = (v, n) => `<div><b>${v}</b><small>${esc(tr(n))}</small></div>`;
      $('ruSheet').innerHTML = `<div class="ruSheetG">${cell(Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), 'Durée')}${cell(run.path.length + 1, 'Salles traversées')}${cell(st.kills, 'Statues brisées')}${cell(st.bestHit || 0, 'Plus gros coup')}${cell('×' + (st.bestCombo || 0), 'Meilleur enchaînement')}${cell(st.dmgDealt, 'Dégâts infligés')}${cell(st.parries, 'Parades')}${cell(st.perfect, 'Esquives parfaites')}</div>` +
        (ending ? `<div class="ruEnding e-${ending}"><b>${esc(tr(ENDINGS[ending].nom))}</b><span>${esc(tr(ENDINGS[ending].txt))}</span><small>${esc(tr('Fin {n} sur {m}', { n: Object.keys(ENDINGS).indexOf(ending) + 1, m: Object.keys(ENDINGS).length }))}</small></div>` : '') +
        (!won && killer ? `<p class="ruSheetK">${esc(tr('Brisé par : {k}', { k: killer }))}</p>` : '') +
        (() => { const o = st.src || {}, tot = Object.values(o).reduce((a, b) => a + b, 0); if (!tot) return '';
          const N = { arme: ['Arme', '#e8d8b8'], spc: ['Capacité spéciale', '#ffd24a'], parade: ['Parades', '#ffffff'], foudre: ['Foudre', '#7fc8ff'], feu: ['Feu', '#ff9a4a'], vent: ['Vent', '#b6f0c8'], eau: ['Eau', '#3ab8e0'], roche: ['Roche', '#c8a070'], sang: ['Sang', '#e0304a'], autre: ['Reliques et ricochets', '#b9a0ff'] };
          return `<div class="ruSheetD"><small>${esc(tr('D\'où viennent tes dégâts'))}</small>` + Object.entries(o).sort((a, b) => b[1] - a[1]).filter(([, v]) => v / tot >= 0.01).map(([k, v]) => `<p><span>${esc(tr(N[k]?.[0] || k))}</span><i><b style="width:${(v / tot * 100).toFixed(1)}%;background:${N[k]?.[1] || '#aaa'}"></b></i><em>${Math.round(v / tot * 100)} %</em></p>`).join('') + '</div>'; })() +
        `<div class="ruSheetR">${Object.keys(run.relics).map(id => `<span class="p-${RELICS[id].pool || 'normal'}" title="${esc(tr(RELICS[id].nom))}">${esc(tr(RELICS[id].nom)[0])}</span>`).join('') || `<small>${esc(tr('Aucune relique'))}</small>`}</div>` +
        `<div class="ruSheetP">${run.path.map(r => `<i style="--c:${HEX(REWARD_COLOR[r])}"></i>`).join('')}</div>`; }
    $('ruEndD').innerHTML = `<i class="ruGem"></i>+${gain} <small>${esc(tr("poussière d'or pour l'Atelier"))}</small>` + (run.titan ? ` &nbsp; <i class="ruShard"></i>+${run.titan} <small>${esc(tr('éclats de titan'))}</small>` : '');
    const news = [];   // ce que cette descente a ouvert : un héros, une porte finale, la Ferveur
    if (Object.keys(CHARS).every(heroOpen)) unlock('heros-10');
    for (const id of Object.keys(CHARS)) if (heroOpen(id) && !heroesBefore.includes(id)) news.push(tr('{h} te rejoint : choisis-le dans l\'onglet Héros.', { h: tr(CHARS[id].nom) }));
    if (firstWin) news.push(tr('Une porte s\'est ouverte derrière l\'Archonte : les Abysses.'));
    if (bs.includes('coeur') && prog.bosses.coeur === 1) news.push(tr('Le Ciel brisé s\'ouvre derrière l\'Archonte.'));
    if (bs.some(b => b === 'coeur' || b === 'astre') && prog.bosses.coeur && prog.bosses.astre && !prog.bosses.neant && (bs.includes('coeur') ? prog.bosses.coeur : prog.bosses.astre) === 1) news.push(tr('La Faille s\'ouvre après le Cœur et l\'Astre.'));
    if (won && run.ferveur >= fvOpen() - 1 && run.ferveur < FERVEUR_MAX) news.push(tr('La Ferveur {n} est ouverte.', { n: Math.min(FERVEUR_MAX, run.ferveur + 1) }));
    $('ruEndN').innerHTML = news.map(n => `<span>${esc(n)}</span>`).join('');
  }

  // ---- les événements de la simulation : le son, les éclats, les secousses
  const MAT_DUST = { marbre: [0.93, 0.9, 0.84], noir: [0.35, 0.32, 0.3], bronze: [0.55, 0.62, 0.5] };
  function puff(x, y, z, n, col, spd = 2, sz = 0.5) { for (let i = 0; i < n; i++) dust.emit({ x: x + (Math.random() - 0.5) * 0.4, y: y + Math.random() * 0.5, z: z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * spd, vy: Math.random() * spd * 0.6, vz: (Math.random() - 0.5) * spd, max: 0.9 + Math.random() * 0.8, s0: sz * 0.4, s1: sz * (1.6 + Math.random()), r: col[0], g: col[1], b: col[2], a: 0.5, drag: 0.94 }); }
  function spark(x, y, z, n, spd = 7, c = [1, 0.78, 0.35]) { for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, u = Math.random(); sparks.emit({ x, y, z, vx: Math.cos(a) * spd * (0.4 + u), vy: 1 + Math.random() * spd * 0.7, vz: Math.sin(a) * spd * (0.4 + u), max: 0.25 + Math.random() * 0.35, s0: 0.12, s1: 0.02, r: c[0], g: c[1], b: c[2], a: 1, grav: 14, drag: 0.95 }); } }
  const ICE = [0.6, 0.85, 1], BOLT = [0.7, 0.88, 1], FIRE = [1, 0.55, 0.15];
  const addShake = v => { if (set.shake) shake = Math.min(1, shake + v); };
  function onEvents() {
    for (const e of S.ev) {
      const F = e.id ? foes.get(e.id) : null;
      audio.at(e.x != null && S.hero ? e.x - S.hero.x : 0);
      { const rm = RUMBLE[e.t]; if (rm) rumble(...rm); }
      switch (e.t) {
        case 'swing': audio.swing(e.k, e.heavy, S.run.weapon); if (e.shot) audio.throwS(); break;
        case 'hit': {
          addNum(e.x, e.z, e.dmg, e.crit ? 'crit' : e.by === 'fam' || e.by === 'chain' || e.by === 'bolt' ? 'small' : e.heavy ? 'heavy' : '');
          if (e.by === 'fam') { if (F) { const u = F.mat.userData.u; u.uFlash.value = 0.4; } break; }
          const w = e.w || 1;   // le poids de l'arme : une arme lourde fige plus longtemps, secoue plus et lâche plus d'éclats
          if (e.heavy) { punch = Math.max(punch, 0.4 + w * 0.12); rumble(0.2 + w * 0.12, 0.2, 40 + w * 30); S.stop = Math.max(S.stop, Math.round(1 + w * 2.2)); rings.add(e.x, e.z, 0.8 + w * 0.5, 0xfff0d0); }   // le gros coup fige l'image un instant et pousse une onde au sol
          else if (e.by === 'glaive' && w >= 1.4) S.stop = Math.max(S.stop, 2);
          if (!e.heavy && e.by === 'glaive') rumble(w >= 1.2 ? 0.08 * w : 0, w < 1 ? 0.22 : 0.1, Math.round(25 + w * 15));   // une arme légère grésille, une lourde cogne
          if (e.crit) { punch = Math.max(punch, 0.4); spark(e.x, 1.3, e.z, 12, 9); }
          if (F) { const u = F.mat.userData.u; u.uFlash.value = 0.55; u.uCrack.value = Math.max(u.uCrack.value, 1 - e.frac); F.kick = 1; F.kdx = e.dx; F.kdz = e.dz; }
          if (e.by === 'chain' || e.by === 'bolt') break;
          audio.hit(e.mat, e.heavy, e.crit, w); addShake((e.heavy ? 0.45 : 0.2) * (0.6 + w * 0.4));
          puff(e.x, 0.9, e.z, Math.round((e.heavy ? 8 : 4) * w), MAT_DUST[e.mat] || MAT_DUST.marbre, 2.5, 0.35);
          spark(e.x - e.dx * 0.3, 1.1, e.z - e.dz * 0.3, Math.round((e.heavy ? 14 : 7) * (1.4 - w * 0.3)), 6);   // les armes légères font plus d'étincelles, les lourdes plus de poussière
          shards.chip(e.x - e.dx * 0.3, 1.1, e.z - e.dz * 0.3, e.mat, e.dx, e.dz, Math.round((e.heavy ? 5 : 2) * w));
          break;
        }
        case 'pitfall': puff(e.x, 0.2, e.z, 24, [0.2, 0.18, 0.2], 4, 0.9); rings.add(e.x, e.z, 1.6, 0x2a2030); break;
        case 'kill': {
          if (e.mini) unlock('mini-gardien'); if (e.champ) unlock('champion'); if (e.boss && BOSS_COL[e.type]) room.bossLight(null);
          if (F) { shards.shatter(F, e.dx, e.dz, e.heavy ? 1.3 : 1); scene.remove(F.root); F.packed?.forEach(g => g.dispose()); foes.delete(e.id); }
          const bigOne = e.type === 'colosse' || e.type === 'taureau' || e.boss; punch = Math.max(punch, bigOne ? 1 : 0.35);
          audio.shatter(e.mat, bigOne); addShake(e.boss ? 1 : bigOne ? 1 : 0.6); rumble(e.boss ? 1 : bigOne ? 0.55 : 0.2, e.boss ? 1 : 0.35, e.boss ? 600 : 120);
          if (e.frozen) { audio.iceburst(); spark(e.x, 1.2, e.z, 30, 8, ICE); }
          puff(e.x, 0.6, e.z, bigOne ? 40 : 22, MAT_DUST[e.mat] || MAT_DUST.marbre, 4, 0.7); spark(e.x, 1.2, e.z, bigOne ? 40 : 20, 8);
          rings.add(e.x, e.z, bigOne ? 4 : 2.2, 0xffe2b0);
          if (e.boss) { S.stop = 40; S.slow = 90; }
          break;
        }
        case 'parry': audio.parry(); rumble(0.45, 0.8, 160); S.slow = Math.max(S.slow, 44); slowVis = 1; punch = Math.max(punch, 0.6); spark(e.x, 1.2, e.z, 40, 10); rings.add(e.x, e.z, 1.8, 0xffcf6a); addShake(0.35); big(tr('Parade !')); break;
        case 'block': audio.block(); spark(e.x, 1.1, e.z, 8, 4); addShake(0.25); break;
        case 'blocked': audio.block(); spark(e.x, 1.1, e.z, 10, 5); break;
        case 'guardbreak': audio.parry(); spark(e.x, 1.2, e.z, 30, 8); big(tr('Garde brisée')); break;
        case 'hurt': audio.hurt(); rumble(0.7, 0.5, 200); flashHurt = 1; addShake(0.6); puff(e.x, 1, e.z, 6, [0.95, 0.9, 0.85], 2, 0.3); break;
        case 'dodge': audio.dodge(); puff(e.x, 0.1, e.z, 5, [0.85, 0.8, 0.72], 1.5, 0.4); break;
        case 'perfect': audio.perfect(); rumble(0, 0.4, 90); slowVis = 1; big(tr('Esquive parfaite')); if (S.stats.perfect >= 10) unlock('insaisissable'); break;
        case 'tele': audio.tele(e.atk); break;
        case 'slam': audio.slam(); addShake(e.quake ? 1.4 : e.big ? 1 : 0.9); if (e.quake) { rings.add(e.x, e.z, e.r * 0.6, 0xffd27a); rumble(0.9, 0.6, 260); } rings.add(e.x, e.z, e.r + 0.6); puff(e.x, 0.1, e.z, 30, [0.3, 0.28, 0.27], 5, 0.8); for (let i = 0; i < 10; i++) shards.chip(e.x + (Math.random() - 0.5) * 2, 0.2, e.z + (Math.random() - 0.5) * 2, 'pierre', (Math.random() - 0.5), (Math.random() - 0.5), 1); break;
        case 'throw': audio.throwS(); if (e.knives) rumble(0.2, 0.3, 80); break;
        case 'synergy': prog.sseen = prog.sseen || {}; prog.sseen[e.id] = 1; big(tr('Synergie : {n}', { n: tr(SYNERGIES[e.id].nom) }), tr(SYNERGIES[e.id].txt)); audio.bless('aurane'); unlock('synergie'); break;
        case 'gorgon': rings.add(e.x, e.z, 4.5, 0x9fe0a0); spark(e.x, 1, e.z, 30, 6, [0.6, 1, 0.6]); break;
        case 'clepsydre': rings.add(e.x, e.z, 2, 0x9fd8ff); spark(e.x, 1.2, e.z, 24, 4, ICE); break;
        case 'forge': rings.add(e.x, e.z, 3, 0xff7a2a); spark(e.x, 0.4, e.z, 26, 6, FIRE); break;
        case 'midas': spark(e.x, 1, e.z, 26, 5, [1, 0.82, 0.3]); break;
        case 'sisyphe': spark(S.hero.x, 1.4, S.hero.z, 18, 3, [1, 0.82, 0.3]); break;
        case 'chilled': spark(e.x, 1.2, e.z, 14, 3, ICE); break;
        case 'poisoned': spark(e.x, 1.2, e.z, 14, 3, [0.5, 1, 0.4]); break;
        case 'poison': spark(e.x, 1.4, e.z, 5, 1.5, [0.5, 1, 0.4]); break;
        case 'zapcall': spark(e.x, 2.2, e.z, 10, 2, BOLT); break;
        case 'healfoe': audio.bless('morvane'); rings.add(e.x, e.z, e.r, 0x9affc0); spark(e.x, 1.4, e.z, 24, 3, [0.6, 1, 0.75]); break;
        case 'bounce': audio.bounce(); spark(e.x, 1, e.z, 10, 5); break;
        case 'catch': audio.catchS(); break;
        case 'proj': if (tick - projT > 0.07) { projT = tick; audio.proj(); } break;   // les motifs des boss finaux : un son à la fois
        case 'reflect': audio.parry(); spark(e.x, 1.2, e.z, 30, 9); break;
        case 'cut': case 'break': audio.breakS(); spark(e.x, 1.1, e.z, 12, 5); break;
        case 'spawn': audio.spawn(); puff(e.x, 0.1, e.z, e.boss ? 60 : 26, [0.85, 0.8, 0.72], e.boss ? 6 : 3, e.boss ? 1.2 : 0.7); rings.add(e.x, e.z, e.boss ? 6 : 2.4, 0xffd59a); if (e.boss) { addShake(1); const fl = FLOORS[S.run.floor]; big(tr(FOES[e.type].nom), e.gold ? tr('Gardien doré') : !e.mini && fl ? tr(fl.nom) : undefined); if (!e.mini) { intro = { x: e.x, z: e.z, t: 0 }; audio.roar(); }  if (BOSS_COL[e.type]) room.bossLight(BOSS_COL[e.type], e.x, e.z); } break;
        case 'wave': audio.wave(); if (S.room.waves.length > 1) big(tr('Vague {n} sur {m}', { n: e.n + 1, m: e.of })); break;
        case 'cleared': audio.won(); room.setOrb(S.room.orb); big(tr('La salle est vidée'));
          unlock('premiere-salle'); if (e.clean && S.room.kind !== 'fontaine') unlock('intouchable'); break;
        case 'choice': room.setOrb(null); audio.reward(); showChoice(); break;
        case 'reward': room.setOrb(null); audio.reward(); if (e.kind !== 'relique') big(tr(({ vie: 'Ambroisie', vitalite: 'Cœur de marbre', affutage: 'Pierre à aiguiser', poussiere: "Poussière d'or", fontaine: 'Fontaine', titan: 'Éclats de titan' })[e.kind] || '')); break;
        case 'evade': addNum(e.x, e.z, tr('raté'), 'gold'); break;
        case 'icearmor': rings.add(e.x, e.z, 1.4, 0xcdeeff); spark(e.x, 1.2, e.z, 16, 4, [0.8, 0.95, 1]); break;
        case 'carapace': audio.block(); rings.add(e.x, e.z, 2.2, 0xcdeeff); spark(e.x, 1.2, e.z, 30, 6, [0.8, 0.95, 1]); big(tr('Carapace')); break;
        case 'aegis': audio.block(); spark(e.x, 1.2, e.z, 30, 7); rings.add(e.x, e.z, 1.6, 0xffd24a); big(tr('Égide')); break;
        case 'doors': room.setDoors(S.room.doors); audio.door(); break;
        case 'exit': fadeDir = 1; audio.room(); break;
        case 'room': if (e.n === 1 || !mapRooms.length) mapRooms = []; mapRooms.push({ k: S.room.kind, r: S.room.reward }); break;
        case 'freeze': audio.freeze(); spark(e.x, 1.2, e.z, 16, 4, ICE); break;
        case 'iceburst': audio.iceburst(); spark(e.x, 1.2, e.z, 24, 7, ICE); shards.chip(e.x, 1.2, e.z, 'marbre', 0, 0, 4); break;
        case 'icepatch': break;
        case 'bolt': audio.bolt(e.strike); if (e.strike) bolts.strike(e.x, e.z); else bolts.burst(e.x, e.z, e.r); spark(e.x, 0.3, e.z, 14, 6, BOLT); rings.add(e.x, e.z, e.r, 0x9fd8ff); break;
        case 'arc': bolts.arc(e.x1, e.z1, e.x2, e.z2); audio.bolt(false); break;
        case 'crit': spark(e.x, 1.4, e.z, 18, 8, BOLT); break;
        case 'goldkill': prog.golds = (prog.golds || 0) + 1; big(tr('Gardien doré vaincu'), tr('De la poussière, 2 éclats de titan et un coffre d\'or')); audio.revive?.(); break;
        case 'phase': S.slow = Math.max(S.slow, 70); punch = 1; audio.roar(); addShake(1); rumble(0.8, 0.6, 450); big(tr(e.n === 3 ? 'Dernière phase' : FOES[S.foes.find(F => F.id === e.id)?.type]?.final ? 'Deuxième phase' : 'Le temple tremble')); rings.add(e.x, e.z, 8, e.n === 3 ? 0xb07aff : 0xff8a50); break;
        case 'rage': audio.elan(); big(tr('Rythme')); spark(e.x, 1.2, e.z, 24, 6, BOLT); rumble(0, 0.5, 120); break;
        case 'falls': audio.fall(); break;
        case 'fall': if (e.zap) { audio.bolt(true); bolts.strike(e.x, e.z); spark(e.x, 0.3, e.z, 30, 7, BOLT); rings.add(e.x, e.z, e.r, 0xb4dcff); addShake(0.4); break; }
          if (e.burst) { audio.fire(); spark(e.x, 0.4, e.z, 34, 7, FIRE); rings.add(e.x, e.z, e.r, 0xff7a2a); break; }
          if (e.amph) { audio.fire(); spark(e.x, 0.4, e.z, 26, 6, FIRE); rings.add(e.x, e.z, e.r, 0xff7a2a); shards.chip(e.x, 0.5, e.z, 'pierre', 0, 0, 5); break; } audio.slam(); addShake(0.7); puff(e.x, 0.3, e.z, 26, MAT_DUST.marbre, 5, 0.8); for (let i = 0; i < 8; i++) shards.chip(e.x, 0.6, e.z, 'marbre', Math.random() - 0.5, Math.random() - 0.5, 1); break;
        case 'relay': dressHero(); hudMax = 0; $('ruAbSN').textContent = tr(SPECIALS[S.run.C.spc].nom); audio.revive(); if (!e.swap) big(tr('{h} prend la relève', { h: tr(CHARS[e.hero].nom) })); rings.add(e.x, e.z, 4, 0xffe2a0); spark(e.x, 1.2, e.z, 70, 10); lifeLag = 1; break;
        case 'revive': audio.revive(); big(tr('Second souffle')); rings.add(e.x, e.z, 3, 0xffe2b0); spark(e.x, 1, e.z, 40, 8); break;
        case 'elan': audio.elan(); spark(e.x, 1, e.z, 8, 4, [1, 0.9, 0.6]); break;
        case 'nova': audio.fire(); rings.add(e.x, e.z, e.r, 0xff7a2a); spark(e.x, 0.6, e.z, 30, 8, FIRE); addShake(0.4); break;
        case 'spcfx': { const c = { oracle: [0xbfe6ff, [0.75, 0.9, 1]], bacchanale: [0xd88aff, [0.85, 0.6, 1]], malediction: [0x7aff9a, [0.35, 0.8, 0.45]], lumiere: [0xfff2b0, [1, 0.95, 0.7]], ombres: [0x6a5a8a, [0.25, 0.2, 0.32]] }[e.k] || [0xffffff, [1, 1, 1]];   // les capacités à soi : chacune sa couleur
          audio.gust(); rings.add(e.x, e.z, e.r, c[0]); puff(e.x, 0.6, e.z, 22, c[1], 4, 0.55); if (e.k === 'lumiere') { spark(e.x, 1.4, e.z, 30, 9, [1, 0.95, 0.7]); punch = Math.max(punch, 0.4); } break; }
        case 'gust': audio.gust(); rings.add(e.x, e.z, e.r, 0xa8f0c0); puff(e.x, 0.3, e.z, 18, [0.85, 0.95, 0.85], 6, 0.5); break;
        case 'ignite': break;
        // les quatre dieux de la 0.10 : la Marée, la Pierre, le Sang, le Temps
        case 'soak': puff(e.x, 1, e.z, 6, [0.45, 0.75, 1], 2, 0.35); break;
        case 'flot': audio.gust(); rings.add(e.x, e.z, Math.min(e.r, 12), 0x3ab8e0); puff(e.x, 0.3, e.z, Math.min(40, 10 + e.r * 3), [0.5, 0.8, 1], 5, 0.6); break;
        case 'rock': shards.chip(e.x, 1.6, e.z, 'marbre', 0, 0, 5); puff(e.x, 0.2, e.z, 8, [0.7, 0.6, 0.48], 3, 0.5); rings.add(e.x, e.z, 1.4, 0xc8a070); break;
        case 'stone': rings.add(e.x, e.z, 1.3, 0xc8a070); puff(e.x, 1, e.z, 10, [0.75, 0.65, 0.5], 2, 0.4); break;
        case 'stonebreak': audio.block(); shards.chip(e.x, 1.2, e.z, 'marbre', 0, 0, 8); rings.add(e.x, e.z, 1.6, 0xc8a070); break;
        case 'bleed': spark(e.x, 1.2, e.z, 6, 3, [0.9, 0.1, 0.18]); break;
        case 'bleedburst': rings.add(e.x, e.z, Math.min(e.r, 9), 0xe0304a); spark(e.x, 1, e.z, 24, 6, [0.9, 0.1, 0.18]); break;
        case 'slowed': spark(e.x, 2, e.z, 5, 1.5, [1, 0.9, 0.55]); break;
        case 'timestop': audio.freeze(); rings.add(e.x, e.z, e.r, 0xe8d890); if (!e.soft) spark(e.x, 1.2, e.z, 30, 5, [1, 0.92, 0.6]); break;
        case 'holy': big(tr('Salle consacrée'), tr(GODS[e.god].titre)); audio.bless(e.god); break;
        case 'rewind': audio.revive(); big(tr('Sablier')); rings.add(e.x, e.z, 3, 0xe8d890); spark(e.x, 1, e.z, 40, 6, [1, 0.92, 0.6]); break;
        case 'blink': audio.spawn(); puff(e.x, 0.8, e.z, 14, [0.2, 0.18, 0.22], 2, 0.6); puff(e.x2, 0.8, e.z2, 14, [0.2, 0.18, 0.22], 2, 0.6); break;
        case 'lob': audio.throwS(); break;
        case 'floor': prog.fseen = prog.fseen || {}; prog.fseen[FLOORS[e.floor].id] = 1; audio.floor(); { const d = FLOORS[e.floor].depth; big(tr(FLOORS[e.floor].nom), tr('Étage {n}', { n: d + 1 })); if (FLOORS[e.floor].alt) unlock('route'); if (d >= 1) unlock('crypte'); if (d >= 2) unlock('jardins'); } if (FLOORS[e.floor].depth >= 3) unlock('sommet'); break;
        case 'chargeready': audio.parry(); break;
        case 'charged': punch = Math.max(punch, 0.8); addShake(0.5); rings.add(e.x, e.z, 2.6, 0xffe2a0); break;
        case 'combo': if (e.n >= 100) unlock('enchainement'); audio.reward(); { const c = $('ruCombo'); c.classList.remove('mile'); void c.offsetWidth; c.classList.add('mile'); } addNumHero('+' + e.dust); break;
        case 'combobreak': { const c = $('ruCombo'); c.classList.remove('brk'); void c.offsetWidth; c.classList.add('brk'); } break;
        case 'active': audio.bless('titan'); punch = Math.max(punch, 0.7); addShake(0.5); rings.add(e.x, e.z, 4, 0xffe2a0); big(tr(RELICS[e.id].nom)); break;
        case 'activeready': audio.perfect(); break;
        case 'pie': spark(e.x, 1.2, e.z, 6, 2, [1, 0.85, 0.4]); break;
        case 'drop': rings.add(e.x, e.z, 1.2, e.kind === 'tablette' ? 0x9fffd0 : e.kind === 'cle' ? 0xffd24a : e.kind === 'coeur' ? 0xff4a5a : 0xffe2a0); break;
        case 'pickup': ({ cle: audio.key, coeur: audio.heart, relique: audio.relicGet }[e.kind] || audio.buy)(); spark(e.x, 1, e.z, 20, 4, [1, 0.85, 0.4]); if (e.kind === 'relique') { prog.rseen[e.relic] = 1; big(tr(RELICS[e.relic].nom), tr(RELICS[e.relic].txt)); } else if (e.kind === 'tablette') { (prog.tabs ||= {})[e.tab] = 1; big(tr(TABLETS[e.tab].nom), tr(TABLETS[e.tab].txt)); addNum(e.x, e.z, tr('Tablette {n}/3', { n: Math.min(3, S.run.tabs.length) }), 'gold'); } else if (e.kind === 'cle') addNum(e.x, e.z, '+1 ' + tr('clé'), 'gold'); else if (e.kind === 'coeur') addNum(e.x, e.z, '+20', 'heal'); else addNum(e.x, e.z, '+' + e.n, 'gold'); break;
        case 'needkey': audio.locked(); big(tr('Il faut une clé'), tr('Les clés tombent des élites, des champions et des mini-gardiens.')); break;
        case 'chest': if (e.gold) unlock('coffre-or'); audio.chest(e.gold); spark(e.x, 1, e.z, 40, 6, e.gold ? [1, 0.85, 0.3] : [0.9, 0.85, 0.75]); rings.add(e.x, e.z, 2, 0xffe2a0); break;
        case 'lastkill': punch = Math.max(punch, 1); slowVis = 1; addShake(0.5); rings.add(e.x, e.z, 5, 0xfff0c0); break;
        case 'tyche': audio.bless('ilyra'); big(tr('Dé de Tyché'), tr(['+50 % de dégâts dans cette salle', '+30 % de vitesse dans cette salle', '15 points de vie'][e.n])); break;
        case 'won': audio.won(); endRun(true); break;
        case 'death': audio.death(); endRun(false); break;
      }
    }
    S.ev.length = 0; audio.at(0);
  }

  // ---- mettre les statues à jour (positions lissées entre deux pas, poses, fissures, givre, lueurs)
  const lerp = (a, b, t) => a + (b - a) * t, angL = (a, b, t) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };
  const tipV = new THREE.Vector3(), baseV = new THREE.Vector3();
  const beamGeo = new THREE.BoxGeometry(1, 0.7, 1).translate(0, 0, 0.5), beamMat = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), beamM = new Map();
  const waterM = new THREE.MeshStandardMaterial({ color: 0x9fdcff, emissive: 0x3a9cff, emissiveIntensity: 2, transparent: true, opacity: 0.85 }), dagG = new THREE.BoxGeometry(0.06, 0.02, 0.42), dagM = goldMat();
  const javG = new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6).rotateX(Math.PI / 2), javTipG = new THREE.ConeGeometry(0.05, 0.22, 8).rotateX(Math.PI / 2).translate(0, 0, 0.75);
  // la lisibilité : sous chaque statue un cercle rouge et une ombre ; les tirs ennemis en magenta, cerclés de noir, avec leur ombre
  const footD = new THREE.CircleGeometry(1, 32), footR = new THREE.RingGeometry(0.86, 1, 40), footDM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }),
    footRM = new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.7, depthWrite: false }), projShM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }),
    foeOrbM = new THREE.MeshStandardMaterial({ color: 0xffd0ea, emissive: 0xff2a8a, emissiveIntensity: 2 }), rimBackM = new THREE.MeshBasicMaterial({ color: 0x14060e, side: THREE.BackSide }), heroRM = new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, depthWrite: false });
  const javShaftM = bronzeMat(), orbGeo = new THREE.IcosahedronGeometry(0.2, 1), orbMat = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffb040, emissiveIntensity: 2.2 });
  // ---- les familiers : de petites figures d'or, de marbre et de feu, faites de formes simples
  const famM = new Map(), M = (g, m) => new THREE.Mesh(g, m), SPH = new THREE.SphereGeometry(1, 14, 10), BOX = new THREE.BoxGeometry(1, 1, 1), CONE = new THREE.ConeGeometry(1, 1, 10);
  const marbleM = new THREE.MeshStandardMaterial({ color: 0xf2ece0, roughness: 0.35 }), obsM = new THREE.MeshStandardMaterial({ color: 0x1a1418, roughness: 0.25, metalness: 0.3 });
  const glowM = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 });
  const part = (g, m, sx, sy, sz, x, y, z) => { const o = M(g, m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); return o; };
  function makeFam(id) {
    const g = new THREE.Group(), au = goldMat(), add = (...o) => o.forEach(x => g.add(x));
    if (id === 'hibou') { add(part(SPH, au, 0.16, 0.2, 0.15, 0, 0, 0), part(SPH, au, 0.12, 0.12, 0.12, 0, 0.22, 0.02), part(SPH, glowM(0x9fd8ff), 0.03, 0.03, 0.03, 0.05, 0.24, 0.12), part(SPH, glowM(0x9fd8ff), 0.03, 0.03, 0.03, -0.05, 0.24, 0.12)); for (const sx of [-1, 1]) { const w = part(CONE, au, 0.09, 0.3, 0.03, sx * 0.17, 0.02, -0.02); w.rotation.z = sx * 1.2; w.userData.wing = sx; add(w); } g.userData.y = 1.9; }
    else if (id === 'serpent') { const m = new THREE.MeshStandardMaterial({ color: 0x3f8a5a, metalness: 0.6, roughness: 0.3 }); for (let i = 0; i < 6; i++) { const o = part(SPH, i ? m : au, 0.1 - i * 0.01, 0.08 - i * 0.008, 0.1 - i * 0.01, 0, 0, -i * 0.13); o.userData.seg = i; add(o); } g.userData.y = 0.5; }
    else if (id === 'feu_follet') { add(part(SPH, glowM(0xff8a2a), 0.13, 0.13, 0.13, 0, 0, 0), part(SPH, glowM(0xffe0a0), 0.07, 0.07, 0.07, 0, 0.05, 0)); g.userData.y = 1.3; }
    else if (id === 'essaim') { for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.add(part(SPH, au, 0.06, 0.05, 0.08, 0, 0, 0), part(SPH, glowM(0xfff0b0), 0.05, 0.01, 0.03, 0, 0.04, 0)); b.userData.bee = i; add(b); } g.userData.y = 1.1; }
    else if (id === 'chiot') { add(part(BOX, obsM, 0.28, 0.2, 0.45, 0, 0.32, 0)); for (const [x, z] of [[-0.1, 0.15], [0.1, 0.15], [-0.1, -0.15], [0.1, -0.15]]) add(part(BOX, obsM, 0.07, 0.24, 0.07, x, 0.12, z)); for (const x of [-0.13, 0, 0.13]) { add(part(SPH, obsM, 0.09, 0.09, 0.1, x, 0.5, 0.27), part(SPH, glowM(0xff4a2a), 0.02, 0.02, 0.02, x, 0.53, 0.36)); } g.userData.y = 0; }
    else if (id === 'pie') { const bk = new THREE.MeshStandardMaterial({ color: 0x15151c, roughness: 0.3, metalness: 0.4 }); add(part(SPH, bk, 0.12, 0.12, 0.18, 0, 0, 0), part(SPH, marbleM, 0.08, 0.06, 0.1, 0, -0.04, 0.04), part(SPH, bk, 0.08, 0.08, 0.08, 0, 0.1, 0.13), part(CONE, au, 0.025, 0.1, 0.025, 0, 0.1, 0.24)); for (const sx of [-1, 1]) { const w = part(CONE, bk, 0.08, 0.28, 0.02, sx * 0.14, 0.02, -0.02); w.rotation.z = sx * 1.2; w.userData.wing = sx; add(w); } g.userData.y = 1.7; }
    else if (id === 'meduse_bebe') { add(part(SPH, marbleM, 0.13, 0.13, 0.13, 0, 0, 0), part(SPH, glowM(0x9fe0a0), 0.03, 0.03, 0.03, 0.05, 0.02, 0.11), part(SPH, glowM(0x9fe0a0), 0.03, 0.03, 0.03, -0.05, 0.02, 0.11)); const sn = new THREE.MeshStandardMaterial({ color: 0x3f8a5a, metalness: 0.5, roughness: 0.35 }); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, o = part(CONE, sn, 0.025, 0.16, 0.025, Math.sin(a) * 0.12, 0.08, Math.cos(a) * 0.12 - 0.02); o.rotation.set(Math.cos(a) * -0.9, 0, Math.sin(a) * 0.9); add(o); } g.userData.y = 1.5; }
    else if (id === 'cyclope_bebe') { add(part(SPH, marbleM, 0.2, 0.24, 0.18, 0, 0.42, 0), part(SPH, marbleM, 0.13, 0.13, 0.13, 0, 0.72, 0.02), part(SPH, glowM(0xffb040), 0.04, 0.04, 0.03, 0, 0.74, 0.13), part(BOX, marbleM, 0.08, 0.26, 0.08, -0.09, 0.13, 0), part(BOX, marbleM, 0.08, 0.26, 0.08, 0.09, 0.13, 0), part(BOX, bronzeMat(), 0.06, 0.32, 0.06, 0.24, 0.42, 0.08)); g.userData.y = 0; }
    else if (id === 'poulain') { add(part(BOX, marbleM, 0.24, 0.24, 0.55, 0, 0.5, 0), part(BOX, marbleM, 0.12, 0.3, 0.12, 0, 0.72, 0.25), part(BOX, marbleM, 0.11, 0.12, 0.24, 0, 0.86, 0.34)); for (const [x, z] of [[-0.08, 0.2], [0.08, 0.2], [-0.08, -0.2], [0.08, -0.2]]) add(part(BOX, marbleM, 0.06, 0.4, 0.06, x, 0.2, z)); for (const sx of [-1, 1]) { const w = part(CONE, au, 0.12, 0.45, 0.03, sx * 0.25, 0.65, 0); w.rotation.z = sx * 1.3; w.userData.wing = sx; add(w); } g.userData.y = 0; }
    // 0.10 : les six nouveaux, en formes simples (or, marbre, lueurs), comme les autres
    else if (id === 'aiglon') { add(part(SPH, au, 0.13, 0.15, 0.17, 0, 0, 0), part(SPH, marbleM, 0.09, 0.09, 0.09, 0, 0.14, 0.08), part(CONE, au, 0.025, 0.08, 0.025, 0, 0.13, 0.18), part(SPH, glowM(0xbfe0ff), 0.025, 0.025, 0.025, 0.04, 0.16, 0.14)); for (const sx of [-1, 1]) { const w = part(CONE, au, 0.08, 0.34, 0.025, sx * 0.18, 0.02, 0); w.rotation.z = sx * 1.3; w.userData.wing = true; add(w); } g.userData.y = 1.5; }
    else if (id === 'tortue') { add(part(SPH, au, 0.24, 0.12, 0.28, 0, 0.14, 0), part(SPH, marbleM, 0.08, 0.07, 0.09, 0, 0.12, 0.3)); for (const [x, z] of [[-0.16, 0.16], [0.16, 0.16], [-0.16, -0.16], [0.16, -0.16]]) add(part(SPH, marbleM, 0.06, 0.05, 0.07, x, 0.06, z)); g.userData.y = 0; }
    else if (id === 'renard') { const rm = new THREE.MeshStandardMaterial({ color: 0xc8662a, roughness: 0.45, metalness: 0.2 }); add(part(BOX, rm, 0.18, 0.16, 0.4, 0, 0.26, 0), part(BOX, rm, 0.14, 0.13, 0.16, 0, 0.36, 0.25), part(CONE, rm, 0.04, 0.1, 0.04, -0.05, 0.47, 0.25), part(CONE, rm, 0.04, 0.1, 0.04, 0.05, 0.47, 0.25), part(SPH, marbleM, 0.07, 0.07, 0.2, 0, 0.3, -0.3)); for (const [x, z] of [[-0.06, 0.13], [0.06, 0.13], [-0.06, -0.13], [0.06, -0.13]]) add(part(BOX, rm, 0.05, 0.18, 0.05, x, 0.09, z)); g.userData.y = 0; }
    else if (id === 'lucioles') { for (let i = 0; i < 3; i++) { const b = new THREE.Group(); b.add(part(SPH, glowM(0xbfefff), 0.05, 0.05, 0.05, 0, 0, 0)); b.userData.bee = i; add(b); } g.userData.y = 1.2; }
    else if (id === 'dauphin') { const dm = new THREE.MeshStandardMaterial({ color: 0x6aa8d8, roughness: 0.3, metalness: 0.3 }); add(part(SPH, dm, 0.11, 0.11, 0.3, 0, 0, 0), part(CONE, dm, 0.04, 0.12, 0.04, 0, 0.11, -0.02), part(CONE, dm, 0.03, 0.1, 0.03, 0, 0, 0.34), part(SPH, glowM(0x9fe0ff), 0.02, 0.02, 0.02, 0.06, 0.04, 0.2)); g.userData.y = 0.9; }
    else if (id === 'salamandre') { const sm = new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.4, emissive: 0xff5a1a, emissiveIntensity: 0.5 }); for (let i = 0; i < 5; i++) { const o = part(SPH, sm, 0.08 - i * 0.008, 0.06, 0.09 - i * 0.008, 0, 0, -i * 0.11); o.userData.seg = i; add(o); } add(part(SPH, glowM(0xffa040), 0.02, 0.02, 0.02, 0.04, 0.03, 0.06)); g.userData.y = 0.08; }
    scene.add(g); return g;
  }
  // l'aura des élites et des gardiens : un double anneau qui respire au sol et une lueur qui monte
  const auraG = new THREE.RingGeometry(0.82, 1, 48), auraD = new THREE.CircleGeometry(1, 40), auraC = new THREE.CylinderGeometry(1, 1, 1, 32, 1, true);
  function addAura(f, c, r) {
    const mk = (g, o) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const a = new THREE.Group(), r1 = mk(auraG, 0.8), r2 = mk(auraG, 0.5), d = mk(auraD, 0.18), col = mk(auraC, 0.07);
    [r1, r2, d].forEach(m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.03; }); col.position.y = 1.2; col.scale.set(1, 2.4, 1);
    a.add(r1, r2, d, col); a.scale.setScalar(r * 1.9); a.userData = { r1, r2, col }; f.root.add(a); f.aura = a;
  }
  // le Codex des reliques : une carte par relique, rangées par réserve (grisées tant qu'elles n'ont pas été prises), puis les synergies et leurs deux moitiés
  function relicCodex() {
    const ids = Object.keys(RELICS), seen = id => prog.rseen[id], sy = prog.sseen || {}, nm = id => seen(id) ? esc(tr(RELICS[id].nom)) : '???';
    const X = id => !RELICS[id].fam && !RELICS[id].actif, groups = [['normal', 'Reliques du temple', id => !RELICS[id].pool && X(id)], ['fam', 'Familiers', id => RELICS[id].fam], ['actif', 'Objets actifs', id => RELICS[id].actif], ['diable', 'Reliques du diable', id => RELICS[id].pool === 'diable' && X(id)], ['ange', 'Reliques de l\'ange', id => RELICS[id].pool === 'ange' && X(id)], ['boutique', 'Boutique de Charon', id => RELICS[id].pool === 'boutique' && X(id)], ['maudit', 'Reliques maudites', id => RELICS[id].pool === 'maudit']];
    const card = id => { const R0 = RELICS[id], k = R0.pool || 'normal'; return seen(id) ? `<div class="ruRc p-${k}"><i>${esc(tr(R0.nom)[0])}</i><b>${esc(tr(R0.nom))}</b><p>${esc(tr(R0.txt))}</p>${R0.cost ? `<small>${esc(tr(R0.pool === 'diable' ? 'Coûte {n} points de vie maximum' : 'Coûte {n} poussière', { n: R0.cost }))}</small>` : ''}</div>` : `<div class="ruRc unk"><i>?</i><b>???</b><p>${esc(tr('Pas encore trouvée'))}</p></div>`; };
    let h = `<h3>${esc(tr('Reliques'))}</h3><p class="ruHint">${esc(tr('{n} reliques sur {m} trouvées', { n: ids.filter(seen).length, m: ids.length }))}</p>`;
    for (const [k, t, f] of groups) { const L = ids.filter(f); h += `<h4 class="ruRcH p-${k}">${esc(tr(t))} <small>${L.filter(seen).length} / ${L.length}</small></h4><div class="ruRcs">${L.map(card).join('')}</div>`; }
    const sk = Object.keys(SYNERGIES);
    h += `<h3>${esc(tr('Synergies'))}</h3><p class="ruHint">${esc(tr('{n} synergies sur {m} découvertes', { n: sk.filter(id => sy[id]).length, m: sk.length }))}</p><div class="ruRcs">` + sk.map(id => { const Y = SYNERGIES[id]; return `<div class="ruRc syn${sy[id] ? '' : ' unk'}"><i>✦</i><b>${sy[id] ? esc(tr(Y.nom)) : '???'}</b><p class="pair">${nm(Y.a)} + ${nm(Y.b)}</p><p>${sy[id] ? esc(tr(Y.txt)) : esc(tr('Réunis ces deux reliques pendant une descente'))}</p></div>`; }).join('') + '</div>';
    return h;
  }
  // les objets au sol : relique (une sphère d'or qui tourne), clé, cœur, coffres
  const pickM = new Map();
  function makePick(k) {
    const g = new THREE.Group(), au = goldMat();
    if (k === 'relique') g.add(part(SPH, glowM(0xffe2a0), 0.18, 0.18, 0.18, 0, 0, 0), part(new THREE.TorusGeometry(1, 0.06, 6, 30), au, 0.3, 0.3, 0.3, 0, 0, 0));
    else if (k === 'tablette') { const st = stoneMat('marbre', { seed: 7 }); g.add(part(BOX, st, 0.34, 0.46, 0.07, 0, 0, 0), part(BOX, glowM(0x9fffd0), 0.26, 0.03, 0.075, 0, 0.12, 0), part(BOX, glowM(0x9fffd0), 0.2, 0.03, 0.075, 0, 0.02, 0), part(BOX, au, 0.38, 0.04, 0.09, 0, 0.25, 0)); }
    else if (k === 'cle') g.add(part(new THREE.TorusGeometry(1, 0.3, 6, 16), au, 0.09, 0.09, 0.09, 0, 0.16, 0), part(BOX, au, 0.04, 0.28, 0.04, 0, -0.04, 0), part(BOX, au, 0.08, 0.04, 0.04, 0.04, -0.12, 0));
    else if (k === 'coeur') { const m = glowM(0xff4a5a); g.add(part(SPH, m, 0.11, 0.11, 0.1, -0.07, 0.04, 0), part(SPH, m, 0.11, 0.11, 0.1, 0.07, 0.04, 0)); const c = part(CONE, m, 0.155, 0.2, 0.1, 0, -0.1, 0); c.rotation.z = Math.PI; g.add(c); }
    else { const gold = k === 'coffre_or', m = gold ? au : new THREE.MeshStandardMaterial({ color: 0x8a7a62, roughness: 0.6 }); g.add(part(BOX, m, 0.7, 0.42, 0.46, 0, 0.21, 0), part(BOX, gold ? glowM(0xffd27a) : au, 0.72, 0.06, 0.48, 0, 0.42, 0), part(BOX, au, 0.1, 0.14, 0.04, 0, 0.3, 0.24)); g.userData.chest = true; }
    g.userData.y = g.userData.chest ? 0 : 0.7; scene.add(g); return g;
  }
  function syncPicks() {
    const L = S && S.pickups || [], ids = new Set(L.map(P => P.id));
    for (const [id, g] of pickM) if (!ids.has(id)) { scene.remove(g); pickM.delete(id); }
    for (const P of L) { let g = pickM.get(P.id); if (!g) { g = makePick(P.kind); pickM.set(P.id, g); } g.position.set(P.x, g.userData.y + (g.userData.chest ? 0 : Math.sin(tick * 3 + P.id) * 0.1), P.z); if (!g.userData.chest) g.rotation.y = tick * 2; }
  }
  function syncFams(dt) {
    syncPicks();
    for (const f of foes.values()) if (f.aura) { const u = f.aura.userData, p = (tick * 0.8) % 1; u.r1.scale.setScalar(0.9 + Math.sin(tick * 3) * 0.06); u.r2.scale.setScalar(0.6 + p * 0.7); u.r2.material.opacity = 0.5 * (1 - p); u.col.material.opacity = 0.05 + Math.sin(tick * 2.4) * 0.025; }
    const want = new Set(S && S.fam ? FAMS.filter(id => S.run.relics[id] && S.fam[id]) : []);
    for (const [id, g] of famM) if (!want.has(id)) { scene.remove(g); famM.delete(id); }
    for (const id of want) {
      const P = S.fam[id], g = famM.get(id) || (famM.set(id, makeFam(id)), famM.get(id)), y = g.userData.y, k = Math.min(1, dt * 14);
      const ox = g.position.x, oz = g.position.z; g.position.x += (P.x - g.position.x) * k; g.position.z += (P.z - g.position.z) * k; g.position.y = y + (y > 0.3 ? Math.sin(tick * 3 + id.length) * 0.08 : 0);
      const vx = g.position.x - ox, vz = g.position.z - oz; if (vx * vx + vz * vz > 1e-6) g.rotation.y = angL(g.rotation.y, Math.atan2(vx, vz), Math.min(1, dt * 10));
      for (const c of g.children) { if (c.userData.wing) c.rotation.x = Math.sin(tick * 18) * 0.6; if (c.userData.seg) c.position.x = Math.sin(tick * 8 - c.userData.seg) * 0.06; if (c.userData.bee !== undefined) { const a = tick * 9 + c.userData.bee * 2.1; c.position.set(Math.sin(a) * 0.35, Math.sin(a * 1.7) * 0.12, Math.cos(a) * 0.35); } }
    }
  }
  const nums = [], vN = new THREE.Vector3();
  function addNum(x, z, n, k) {
    let o = nums.length >= 28 ? nums.shift() : null; if (!o) { const el = document.createElement('b'); $('ruNums').appendChild(el); o = { el }; } else o.el.className = '';
    Object.assign(o, { x: x + (Math.random() - 0.5) * 0.6, z, y: k === 'small' ? 1.4 : 1.9, t: 0 }); o.el.textContent = k === 'crit' ? n + '!' : n; o.el.className = k; nums.push(o);
  }
  const addNumHero = t => { addNum(S.hero.x, S.hero.z, t, 'gold'); };
  function syncNums(dt) {
    const W = R.domElement.clientWidth, Hh = R.domElement.clientHeight;
    for (let i = nums.length - 1; i >= 0; i--) { const o = nums[i]; o.t += dt; if (o.t > 0.9) { o.el.remove(); nums.splice(i, 1); continue; }
      vN.set(o.x, o.y + o.t * 1.4, o.z).project(cam); o.el.style.transform = `translate(${(vN.x * 0.5 + 0.5) * W}px,${(-vN.y * 0.5 + 0.5) * Hh}px) translate(-50%,-50%) scale(${o.t < 0.12 ? 0.6 + o.t * 5 : 1.2 - o.t * 0.3})`; o.el.style.opacity = String(Math.min(1, (0.9 - o.t) * 4)); }
  }
  let invOn = false;
  function syncInv() {
    const on = scr === 'play' && (keys.has('Tab') || !!navigator.getGamepads?.()[0]?.buttons[8]?.pressed);
    if (on === invOn) return; invOn = on; $('ruInv').hidden = !on; if (!on) return;
    const L = Object.entries(S.run.bless), RL = Object.keys(S.run.relics);
    $('ruInv').innerHTML = `<h3>${esc(tr('Tes reliques et bénédictions'))}</h3><div class="ruRcs">` + RL.map(id => { const R0 = RELICS[id]; return `<div class="ruRc p-${R0.pool || 'normal'}"><i>${esc(tr(R0.nom)[0])}</i><b>${esc(tr(R0.nom))}</b><p>${esc(tr(R0.txt))}</p></div>`; }).join('') +
      L.map(([id, l]) => `<div class="ruRc" style="border-color:${GODS[BLESS[id].god].color}"><i style="background:${GODS[BLESS[id].god].color}">${ROMAN[l]}</i><b>${esc(tr(BLESS[id].nom))}</b><p>${esc(blessText(id, l))}</p></div>`).join('') + (RL.length + L.length ? '' : `<p class="ruHint">${esc(tr('Rien pour le moment'))}</p>`) + '</div>';
  }
  const arrows = [];
  function syncArrows() {
    const W = R.domElement.clientWidth, Hh = R.domElement.clientHeight, H = S.hero;
    // les statues qui préparent un coup (le repère grossit quand le coup approche) et les tirs qui arrivent vers le héros depuis hors de l'image
    const list = S.foes.filter(F => F.st === 'tele').map(F => [F, Math.min(1, F.t / (F.tdur || 30)), 0]);
    for (const P of S.projs) if (P.owner === 'foe' && !P.dead && list.length < 12) { const dx = H.x - P.x, dz = H.z - P.z, d = Math.hypot(dx, dz); if (d < 12 && (dx * P.vx + dz * P.vz) > 0.7 * d * Math.hypot(P.vx, P.vz)) list.push([P, 1 - d / 12, 1]); }
    let n = 0;
    for (const [F, k, shot] of list) {
      vN.set(F.x, 1, F.z).project(cam); const sx = (vN.x * 0.5 + 0.5) * W, sy = (-vN.y * 0.5 + 0.5) * Hh, behind = vN.z > 1;
      if (!behind && sx > 30 && sx < W - 30 && sy > 30 && sy < Hh - 30) continue;
      const cx = W / 2, cy = Hh / 2; let dx = (sx - cx) * (behind ? -1 : 1), dy = (sy - cy) * (behind ? -1 : 1); const kk = Math.min((W / 2 - 34) / Math.abs(dx || 1e-3), (Hh / 2 - 34) / Math.abs(dy || 1e-3));
      let a = arrows[n]; if (!a) { a = document.createElement('i'); $('ruArrows').appendChild(a); arrows.push(a); } n++;
      a.style.display = ''; a.className = shot ? 'p' : ''; a.style.transform = `translate(${cx + dx * kk}px,${cy + dy * kk}px) translate(-50%,-50%) rotate(${Math.atan2(dy, dx)}rad) scale(${(0.75 + k * 0.6).toFixed(2)})`;
    }
    for (let i = n; i < arrows.length; i++) arrows[i].style.display = 'none';
  }
  function syncFigures(alpha, dt) {
    syncNums(dt); syncInv(); syncArrows();
    // la jauge du coup chargé, à côté du héros ; le compteur d'enchaînement à droite
    { const H = S.hero, c = $('ruCharge'), on = H.charge > 4; c.hidden = !on; if (on) { vN.set(H.x, 2.3, H.z).project(cam); c.style.transform = `translate(${(vN.x * 0.5 + 0.5) * R.domElement.clientWidth}px,${(-vN.y * 0.5 + 0.5) * R.domElement.clientHeight}px) translate(-50%,-50%)`; c.style.setProperty('--p', Math.min(100, H.charge / 30 * 100) + '%'); c.classList.toggle('ready', H.charge >= 30); } }
    { const n = S.combo || 0, c = $('ruCombo'); c.hidden = n < 5; if (n >= 5) { $('ruComboN').textContent = '×' + n; c.style.setProperty('--t', String((S.comboT || 0) / 240)); c.classList.toggle('hot', n >= 50); } }
    const H = S.hero; syncFams(dt);
    hero.root.position.set(lerp(hero.prev.x, H.x, alpha), 0, lerp(hero.prev.z, H.z, alpha));
    hero.root.rotation.y = angL(hero.root.rotation.y, H.face, Math.min(1, dt * 22));
    const sp = Math.hypot(H.vx, H.vz); hero.ph += dt * sp * 1.35; hero.stepPh += dt * sp * 1.35;
    if (hero.stepPh > Math.PI && H.st === 'free') { hero.stepPh -= Math.PI; audio.step(); }
    applyPose(hero, heroPose(H, S.run.W, tick, H.st === 'free' ? sp : 0, hero.ph), Math.min(1, dt * (H.st === 'atk' ? 30 : 16)));
    hero.shieldArm.visible = H.shield;
    if (hero.lash) hero.lash.rotation.x = Math.sin(tick * 7) * 0.12 + (H.st === 'atk' ? -0.35 : 0);   // la lanière du fouet ondule
    hero.root.visible = !(H.inv > 0 && H.st !== 'dead' && H.inv < HERO.hurtInv - 6 && S.room.phase === 'fight' && Math.floor(tick * 20) % 2 === 0);
    if (H.rage > 0 && Math.random() < dt * 30) sparks.emit({ x: hero.root.position.x + (Math.random() - 0.5) * 0.5, y: 0.3 + Math.random() * 1.4, z: hero.root.position.z + (Math.random() - 0.5) * 0.5, vx: 0, vy: 1.4, vz: 0, max: 0.5, s0: 0.18, s1: 0.02, r: 0.55, g: 0.8, b: 1, a: 1 });   // le Rythme de Néréa
    updateScarf(hero, Math.min(dt, 1 / 30), wind.set(Math.sin(tick * 0.7) * 2 - H.vx * 1.5, 0, 3 - H.vz * 1.5));
    const M = H.st === 'atk' ? S.run.W.combo[H.k] : null, swingOn = !!M && !!M.range && H.t >= M.start - 1 && H.t <= M.start + M.act + 3;
    trail.push(baseWorld(hero, baseV), tipWorld(hero, tipV, hero.tipLen), swingOn);
    if (S.shield) { shieldM.visible = true; shieldM.position.set(S.shield.x, 1.0, S.shield.z); shieldM.rotation.set(0.25, S.shield.spin * 0.55, 0); } else shieldM.visible = false;
    const seen = new Set();
    let liveN = 0; for (const F of S.foes) if (F.hp > 0) liveN++; const foeSh = liveN <= (load ? 8 : 14);   // au-delà de 14 statues, plus d'ombre portée : le disque au sol suffit
    for (const F of S.foes) {
      let f = foes.get(F.id);
      if (f && f.shOn !== foeSh) { f.shOn = foeSh; for (const o of f.casters) o.castShadow = foeSh; }
      if (!f) { f = makeFoe(F.type, F.id * 1.37, F.elite, F.aff); f.prev = { x: F.x, z: F.z };
        if (F.gold) { const old = f.mat, m = stoneMat('or', { seed: F.id }); f.root.traverse(o => { if (o.material === old) o.material = m; }); f.mat = m; }   // le gardien doré
        // seules les grosses pièces font de l'ombre (18 sur 42 en moyenne) : avec beaucoup de statues, l'ombre coûtait deux fois l'image
        packFig(f); f.root.updateMatrixWorld(true); f.casters = []; f.root.traverse(o => { if (!o.isMesh || !o.castShadow) return; o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); o.getWorldScale(shV); if (o.geometry.boundingSphere.radius * Math.max(shV.x, shV.y, shV.z) > 0.14) f.casters.push(o); else o.castShadow = false; }); f.shOn = true; f.ph = 0; f.kick = 0; foes.set(F.id, f); scene.add(f.root); f.root.rotation.y = F.face; if (F.mini) f.root.scale.multiplyScalar(1.5); else if (F.champ) f.root.scale.multiplyScalar(1.2);
        { const u = f.mat.userData.u; u.uRim.value.setHex(F.elite || F.champ ? 0xffb050 : 0xff5a44).multiplyScalar(FOES[F.type].boss ? 0.45 : 0.6);
          const g = new THREE.Group(), d = new THREE.Mesh(footD, footDM), ring = new THREE.Mesh(footR, footRM); d.rotation.x = ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012; g.add(d, ring);
          g.scale.setScalar(FOES[F.type].r * 1.25 / (f.root.scale.x || 1)); g.position.y = 0.02; f.root.add(g); f.foot = g; }
        if (F.elite || F.mini || F.champ || FOES[F.type].boss) addAura(f, FOES[F.type].boss ? (FOES[F.type].final ? 0xb07aff : 0xffb040) : F.mini ? 0xff7a2a : F.champ ? 0xffe070 : F.elite === 'protecteur' ? 0x7ac8ff : F.elite === 'etendard' ? 0xff3a5a : 0xff5a3a, FOES[F.type].r * (F.mini ? 1.5 : 1)); }
      seen.add(F.id);
      const T = FOES[F.type], fx = lerp(f.prev.x, F.x, alpha), fz = lerp(f.prev.z, F.z, alpha), A = (F.atkL || T.atk)[F.atk];
      f.kick = Math.max(0, f.kick - dt * 8);
      let fy = 0;
      if (A?.target && !A.blink && F.st === 'act') fy = Math.sin(Math.PI * Math.min(1, F.t / A.act)) * 2.8;   // le bond de la Gardienne
      f.root.position.set(fx + (f.kdx || 0) * f.kick * 0.08, fy, fz + (f.kdz || 0) * f.kick * 0.08); if (f.foot) f.foot.position.y = (0.02 - fy) / (f.root.scale.y || 1);
      const u = f.mat.userData.u; u.uFlash.value = Math.max(0, u.uFlash.value - dt * 7);
      u.uIce.value += ((F.frozen > 0 ? 1 : (F.chill || 0) / 5 * 0.5) - u.uIce.value) * Math.min(1, dt * 10);
      if (F.frozen > 0) continue;   // gelée : elle ne bouge plus, elle garde sa pose
      f.root.rotation.y = angL(f.root.rotation.y, F.face, Math.min(1, dt * 18));
      const fsp = Math.hypot(F.vx, F.vz); f.ph += dt * fsp * (T.r > 0.9 ? 0.9 : 1.4);
      applyPose(f, foePose(F, T, tick, F.st === 'move' ? fsp : 0, f.ph), Math.min(1, dt * (F.st === 'act' ? 28 : 12)));
      // l'annonce : l'arme s'allume d'or, la trace au sol se remplit
      let glow = 0;
      if (F.st === 'tele' && !A.summon) { glow = F.t / F.tdur; tele.show(F, A, glow, 0.35 + glow * 0.65); }
      else if (F.st === 'tele') glow = F.t / F.tdur;
      else if (F.st === 'act' && !A.proj && !A.orbs && !A.summon) { glow = 1; tele.show(F, A, 1, 1 - F.t / Math.max(1, A.act) * 0.6); }
      for (const g of f.glow) g.emissive.setRGB(1, 0.62, 0.18).multiplyScalar(glow * glow * 2.4);
      if (f.halo) f.halo.rotation[f.haloAxis || 'z'] = tick * 0.6;
      if (f.beat) { const p = Math.pow(Math.max(0, Math.sin(tick * (F.phase > 1 ? 4.6 : 3.2))), 12); f.beat.scale.setScalar(1 + p * 0.07 + glow * 0.05); }   // le Cœur bat, plus vite quand il s'énerve
      if (A?.beam && F.st === 'act') {   // le rayon de l'Astre et du Néant : une colonne de lumière couchée, qui suit son regard
        let m = beamM.get(F.id); if (!m) { m = new THREE.Mesh(beamGeo, beamMat.clone()); if (F.type === 'neant') m.material.color.setHex(0xc8a0ff); else if (F.type === 'sculpteur') m.material.color.setHex(0x9fffd0); scene.add(m); beamM.set(F.id, m); }
        m.userData.seen = true; m.position.set(fx, 1.25, fz); m.rotation.y = F.face; m.scale.set(A.lw, 1 + Math.sin(tick * 37) * 0.08, A.line); m.material.opacity = 0.5 + Math.sin(tick * 23) * 0.1;
        if (Math.random() < dt * 40) { const u = Math.random() * A.line; sparks.emit({ x: fx + Math.sin(F.face) * u, y: 1.2, z: fz + Math.cos(F.face) * u, vx: (Math.random() - 0.5) * 2, vy: 1.5, vz: (Math.random() - 0.5) * 2, max: 0.4, s0: 0.25, s1: 0.03, r: 1, g: 0.9, b: 0.6, a: 1 }); }
      }
      if (f.wings) for (const [i, w] of f.wings.entries()) w.rotation.z = (i ? -1 : 1) * (0.15 + Math.sin(tick * 1.6) * 0.06 + (F.st === 'roar' ? 0.4 : 0) + (A?.target && F.st === 'act' ? 0.5 : 0));
      if (f.affCol && f.aff !== 'mini' && Math.random() < dt * 6) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.6, y: 0.4 + Math.random() * 1.4 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0.8, vz: 0, max: 0.6, s0: 0.12, s1: 0.02, r: f.affCol.r, g: f.affCol.g, b: f.affCol.b, a: 0.9 });   // la lueur d'une variante
      if (F.burn > 0 && Math.random() < dt * 20) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.5, y: 0.6 + Math.random() * 1.2 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.5, vx: 0, vy: 1.6, vz: 0, max: 0.45, s0: 0.2, s1: 0.03, r: 1, g: 0.5, b: 0.12, a: 1 });
      { const S0 = S; if (S0 && F.soakT > S0.f && Math.random() < dt * 10) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.5, y: 0.4 + Math.random() * 1.2 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.5, vx: 0, vy: -1.6, vz: 0, max: 0.4, s0: 0.1, s1: 0.03, r: 0.4, g: 0.75, b: 1, a: 1 });   // trempée : l'eau dégoutte
        if (S0 && F.bleedT > S0.f && Math.random() < dt * 8) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.4, y: 0.5 + Math.random() * 1.1 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.4, vx: 0, vy: -1.2, vz: 0, max: 0.5, s0: 0.1, s1: 0.04, r: 0.85, g: 0.06, b: 0.14, a: 1 });   // elle saigne
        if (S0 && F.slowT > S0.f && Math.random() < dt * 6) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.7, y: 0.3 + Math.random() * 1.6 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.7, vx: 0, vy: 0.2, vz: 0, max: 0.9, s0: 0.08, s1: 0.08, r: 1, g: 0.9, b: 0.55, a: 0.8 }); }   // ralentie : de la poussière d'or suspendue
      if (F.st === 'stun' && Math.random() < dt * 12) sparks.emit({ x: fx + (Math.random() - 0.5) * 0.4, y: 2.0 * Math.max(1, T.r * 1.6), z: fz + (Math.random() - 0.5) * 0.4, vx: 0, vy: 0.6, vz: 0, max: 0.5, s0: 0.12, s1: 0.04, r: 1, g: 0.85, b: 0.4, a: 1 });
    }
    tele.sweep();
    for (const [id, m] of beamM) { if (!m.userData.seen) { scene.remove(m); m.material.dispose(); beamM.delete(id); } else m.userData.seen = false; }
    for (const [id, f] of foes) if (!seen.has(id)) { scene.remove(f.root); f.packed?.forEach(g => g.dispose()); foes.delete(id); }
    const live = new Set();
    for (const P of S.projs) {
      let m = projM.get(P.id);
      if (!m) {
        m = new THREE.Group();
        if (P.kind === 'orbe') { const o = new THREE.Mesh(orbGeo, P.owner === 'hero' ? orbMat : foeOrbM); m.add(o); m.userData.tip = null; if (P.owner !== 'hero') m.add(new THREE.Mesh(orbGeo, rimBackM)).scale.setScalar(1.6); }
        else if (P.kind === 'eau') { const o = new THREE.Mesh(orbGeo, waterM); o.scale.set(1.2, 0.8, 2.2); m.add(o); m.userData.tip = null; m.userData.spin = false; }
        else if (P.kind === 'dague') { m.add(new THREE.Mesh(dagG, dagM)); m.userData.tip = null; m.userData.spin = false; }
        else if (P.kind === 'fleche') { const sh = new THREE.Mesh(javG, javShaftM); sh.scale.set(0.6, 0.6, 0.55); m.add(sh); const tip = new THREE.Mesh(javTipG, dagM); tip.scale.setScalar(0.55); m.add(tip); m.userData.tip = null; m.userData.spin = false; }
        else { m.add(new THREE.Mesh(javG, javShaftM)); const tip = new THREE.Mesh(javTipG, goldMat()); m.add(tip); m.userData.tip = tip.material; }
        if (P.owner !== 'hero') { const sh = new THREE.Mesh(footD, projShM); sh.rotation.x = -Math.PI / 2; sh.scale.setScalar(0.32); sh.position.y = -(P.kind === 'orbe' ? 1.1 : 1.25) + 0.02; m.add(sh); }
        scene.add(m); projM.set(P.id, m);
      }
      live.add(P.id); m.position.set(P.x, P.kind === 'orbe' ? 1.1 : 1.25, P.z); m.rotation.y = Math.atan2(P.vx, P.vz);
      if (m.userData.tip) { if (P.owner === 'hero') m.userData.tip.emissive.setRGB(3, 1.8, 0.6); else m.userData.tip.emissive.setRGB(2.4, 0.3, 1.1); }
      else if (m.userData.spin !== false) m.rotation.x = tick * 5;
      const wet = P.kind === 'eau';
      sparks.emit({ x: P.x, y: 1.2, z: P.z, vx: 0, vy: 0, vz: 0, max: P.kind === 'orbe' || wet ? 0.35 : 0.18, s0: P.kind === 'orbe' || wet ? 0.3 : 0.14, s1: 0.02, r: wet ? 0.5 : 1, g: wet ? 0.85 : P.owner === 'hero' ? 0.8 : 0.25, b: wet ? 1 : P.owner === 'hero' ? 0.4 : 0.6, a: 0.8 });
    }
    for (const [id, m] of projM) if (!live.has(id)) { scene.remove(m); projM.delete(id); }
    haz.sync(S.haz);
  }

  // ---- la caméra : de trois quarts au-dessus. Elle suit le héros, regarde un peu devant lui (où il court, où il vise),
  // recule quand les statues s'écartent, garde le gardien dans l'image (là où il va retomber pendant un bond), donne un petit coup aux grands chocs
  const OFF = new THREE.Vector3(0, 10.2, 7.6), v3 = new THREE.Vector3(), v3b = new THREE.Vector3(), look = new THREE.Vector3(), lead = new THREE.Vector3();
  let intro = null, cine = null;   // cine : la scène de fin (8 s, passable)   // l'arrivée d'un gardien : la caméra va le voir, puis revient
  let camHold = null, lastI = null, zoom = 1, punch = 0, fov = 40, projT = 0;
  function camUpdate(dt) {
    if (camHold) { cam.position.copy(camHold[0]); cam.lookAt(camHold[1]); return; }
    punch = Math.max(0, punch - dt * 3.5);
    if (!S) {   // le menu : un lent mouvement autour du héros, qui reste dans la moitié droite de l'image (le menu est à gauche)
      const a = 0.35 + Math.sin(tick * 0.08) * 0.45, d = 6.4, hx = 0, hz = 1.5;
      cam.position.set(hx + Math.sin(a) * d, 2.5 + Math.sin(tick * 0.13) * 0.2, hz + Math.cos(a) * d);
      const rx = Math.cos(a), rz = -Math.sin(a), w = view.clientWidth, side = w > 1100 ? 2.2 : w > 860 ? 1.4 : 0;
      cam.lookAt(hx - rx * side, 1.25, hz - rz * side);
      if (cam.fov !== 40) { cam.fov = 40; cam.updateProjectionMatrix(); }
      return;
    }
    const H = S.hero, I = lastI, L = S.room.layout.r, fight = S.room.phase === 'fight';
    // devant le héros : sa course (amortie), et sa visée en combat
    lead.lerp(v3b.set(H.vx * 0.22, 0, H.vz * 0.22), 1 - Math.exp(-dt * 3));
    let lx = 0, lz = 0; if (I && fight && set.aim !== false) { const d = Math.hypot(I.ax, I.az) || 1; const k = Math.min(1.4, d * 0.22); lx = I.ax / d * k; lz = I.az / d * k; }
    v3.set(H.x + lx + lead.x, 0, H.z + lz + lead.z);
    if (S.room.phase === 'doors' || S.room.phase === 'exit') v3.lerp(v3b.set(0, 0, -(L - 3)), 0.45);   // les portes : on regarde vers le fond
    // le gardien : on cadre le milieu entre lui et le héros ; pendant un bond, c'est le cercle où il retombe qui compte
    let spread = 0;
    const B = S.foes.find(F => FOES[F.type].boss && F.st !== 'spawn');
    if (B) {   // pendant un bond : le milieu entre où il est et où il retombe, et un peu plus de recul (il est en l'air)
      const A = (B.atkL || FOES[B.type].atk)[B.atk], jump = (B.st === 'act' || B.st === 'tele') && A?.target && !A.blink;
      const bx = jump ? (B.x + B.tx) / 2 : B.x, bz = jump ? (B.z + B.tz) / 2 : B.z; v3.lerp(v3b.set(bx, 0, bz - (jump ? 1.5 : 0)), 0.4); spread = Math.hypot(bx - H.x, bz - H.z) * 0.6 + (jump ? 5 : 0);
    }
    else if (fight) for (const F of S.foes) if (F.st !== 'spawn') spread = Math.max(spread, Math.min(11, Math.hypot(F.x - H.x, F.z - H.z)));
    v3.z = Math.max(v3.z, H.z - 3.4);   // le héros ne doit jamais tomber au bas de l'image, même quand on cadre un gardien loin devant
    v3.x = Math.max(-(L - 4.5), Math.min(L - 4.5, v3.x)); v3.z = Math.max(-(L - 2.5), Math.min(L - 3, v3.z));
    camT.lerp(v3, 1 - Math.exp(-dt * 5));
    const want = ((S.room.phase === 'doors' || S.room.phase === 'exit') ? 1.25 : 1 + Math.max(0, Math.min(0.2, (spread - 6.5) / 18))) * bigCam * (S.slow > 0 ? 0.94 : 1);
    zoom += (want - zoom) * Math.min(1, dt * 1.6);
    const z = (S.lost ? 0.75 : 1) * zoom;
    camP.copy(camT).addScaledVector(OFF, z);
    shake = Math.max(0, shake - dt * 2.2); const s = shake * shake * 0.35;
    cam.position.set(camP.x + (Math.sin(tick * 47) + Math.sin(tick * 23)) * s, camP.y + Math.sin(tick * 39) * s, camP.z + Math.sin(tick * 31) * s);
    look.set(camT.x, 0.9, camT.z - 0.4);
    if (cine && cine.t > 0) {   // la scène de fin : un lent tour autour du héros, qui monte pour l'ascension et la vraie fin
      const H = S.hero, t = cine.t, up = cine.k === 'divin' || cine.k === 'vraie' ? t * 0.35 : 0, a = H.face + Math.PI + 0.9 - t * 0.16, d = 6.2 - Math.min(2.2, t * 0.35);
      cam.position.lerp(v3b.set(H.x + Math.sin(a) * d, 1.4 + up + Math.sin(t * 0.5) * 0.15, H.z + Math.cos(a) * d), Math.min(1, t * 0.9)); cam.lookAt(H.x, 1.25 + up * 0.5, H.z); return;
    }
    if (intro) {   // 1,8 s : on s'approche du gardien en contre-plongée, puis on revient sur le héros
      intro.t += dt; const u = intro.t / 1.8, k = u < 0.25 ? u / 0.25 : u > 0.7 ? Math.max(0, (1 - u) / 0.3) : 1, e = k * k * (3 - 2 * k);
      if (u >= 1 || set.shake === false) intro = null;
      else { cam.position.lerp(v3b.set(intro.x + 1.5, 1.6, intro.z + 6.5), e * 0.85); look.lerp(v3b.set(intro.x, 2.4, intro.z), e); }
    }
    const D = fadeDir > 0 && S.room.phase === 'exit' && S.room.doors[S.room.exit];
    if (D && set.shake !== false) {   // la caméra s'avance vers la porte et la passe (à la place d'un simple fondu)
      const k = fade * fade * (3 - 2 * fade), dl = Math.hypot(D.x, D.z) || 1, ux = D.x / dl, uz = D.z / dl;
      cam.position.lerp(v3b.set(D.x + ux * 1.2 * k, 1.7, D.z + uz * 1.2 * k), k * 0.92);
      look.lerp(v3b.set(D.x + ux * 6, 1.5, D.z + uz * 6), k);
    }
    cam.lookAt(look);
    const f = 40 - punch * punch * 1.6 * (set.shake ? 1 : 0); if (Math.abs(f - fov) > 0.01) { fov = f; cam.fov = f; cam.updateProjectionMatrix(); }
  }

  // ---- la vie, les capacités, la Gardienne, les messages
  let mapRooms = [];
  const GREEK = { ilias: 'Ι', nerea: 'Ν', thoros: 'Θ', kassia: 'Κ', brontes: 'Β', ione: 'Ι', lycos: 'Λ', meroe: 'Μ', aster: 'Α', skia: 'Σ', pyrrha: 'Π', orion: 'Ω', eurydice: 'Ε' };
  let hudRel2 = '', hudMax = 0, hudHp = 0, scdTop = 0, hudPath = '', hudRel = null, hudHp2 = 0;
  function hud(dt) {
    if (!S) return;
    if (S.hub) { hubHud(); return; }
    const H = S.hero, max = S.run.maxHp, f = H.hp / max; lifeLag = Math.max(f, lifeLag - dt * 0.4);
    // la plaque du héros : sa lettre grecque, la vie (graduée tous les 10 points, rouge et battante sous 30 %), les charges d'esquive en losanges
    $('ruLife').style.width = (f * 100) + '%'; $('ruLifeLag').style.width = (lifeLag * 100) + '%'; $('ruLifeT').textContent = H.hp + ' / ' + max;
    if (hudMax !== max) { hudMax = max; $('ruTicks').style.backgroundSize = (1000 / max) + '% 100%'; $('ruMedL').textContent = GREEK[S.run.hero] || 'Ι'; $('ruHeroN').textContent = tr(CHARS[S.run.hero]?.nom || ''); }
    $('ruLifeB').style.visibility = S.run.relics.bandeau ? 'hidden' : '';
    $('ruLifeB').classList.toggle('low', f < 0.3); if (H.hp > hudHp) { const b = $('ruLifeB'); b.classList.remove('heal'); void b.offsetWidth; b.classList.add('heal'); } hudHp = H.hp;
    $('ruMed').style.setProperty('--p', (f * 100).toFixed(1) + '%');
    // sous la vie : les boucliers d'égide (un par coup paré d'avance) et, dans La Relève, les héros qui attendent leur tour
    const rk2 = (H.aegis || 0) + (H.stone || 0) * 10 + ':' + (S.run.relay || []).map(r => r.hero + Math.round((r.frac ?? 1) * 20)).join() + (S.run.swapCd > 0);
    if (rk2 !== hudRel2) { hudRel2 = rk2; $('ruAegis').innerHTML = '<i></i>'.repeat(Math.min(6, H.aegis || 0)) + '<i class="st"></i>'.repeat(Math.min(3, H.stone || 0));
      $('ruRelay').innerHTML = (S.run.relay || []).map(r => `<i title="${esc(tr(CHARS[r.hero].nom))}" style="--f:${Math.round((r.frac ?? 1) * 100)}%"${S.run.swapCd > 0 ? ' class="cd"' : ''}>${GREEK[r.hero] || ''}</i>`).join(''); }
    const dm = dodgeMax(S), dc = dodgeCd(S);
    if ($('ruPips').childElementCount !== dm) $('ruPips').innerHTML = '<i></i>'.repeat(dm);
    [...$('ruPips').children].forEach((p, i) => { p.className = i < H.dch ? 'on' : i === H.dch && H.dcd > 0 ? 'fill' : ''; if (i === H.dch) p.style.setProperty('--p', ((1 - H.dcd / dc) * 100).toFixed(0) + '%'); });
    // les capacités : un cercle qui se remplit, les secondes qui restent, un éclat quand elle revient
    const cd = (id, v, left) => { const e = $(id), r = e.firstChild; r.style.setProperty('--p', ((1 - Math.max(0, Math.min(1, v))) * 100).toFixed(1) + '%'); r.lastChild.textContent = v > 0 && left > 6 ? (left / 60).toFixed(1) : ''; const rd = v <= 0; if (rd && !e.classList.contains('ready')) { e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); } e.classList.toggle('ready', rd); };
    { const A = S.run.active; $('ruAbA').hidden = !A; if (A) { const mx = RELICS[A].actif; cd('ruAbA', 1 - Math.min(1, S.run.charge / mx), 0); $('ruAbA').querySelector('em').textContent = S.run.charge < mx ? S.run.charge + '/' + mx : ''; if ($('ruAbAN').dataset.id !== A) { $('ruAbAN').dataset.id = A; $('ruAbAN').textContent = tr(RELICS[A].nom).split(' ')[0]; $('ruAbA').title = tr(RELICS[A].nom) + ' : ' + tr(RELICS[A].txt); } } }
    $('ruAbR').hidden = !(H.rage > 0); if (H.rage > 0) cd('ruAbR', 1 - H.rage / S.run.C.rythme.t, 0);
    if (H.scd > scdTop || H.scd === 0) scdTop = H.scd; const scdMax = Math.max(1, scdTop);   // la durée de la dernière recharge, gardée par l'interface
    cd('ruAbD', H.dch > 0 ? 0 : H.dcd / dc, H.dch > 0 ? 0 : H.dcd); cd('ruAbP', H.st === 'parry' ? 1 : H.pcd / HERO.parry.cd, H.pcd); cd('ruAbS', S.shield ? 1 : H.scd / scdMax, H.scd);
    const Rm = S.room, n = S.run.room + 1, fl = FLOORS[S.run.floor];
    $('ruRoom').innerHTML = `<small>${esc(tr(fl.nom))}${S.run.ferveur ? ' · ' + esc(tr('Ferveur {n}', { n: S.run.ferveur })) : ''}</small>` + esc(Rm.kind === 'boss' ? tr('Le gardien de l\'étage') : tr('Salle {n} sur {m}', { n, m: floorOf(S.run.floor).rooms + 1 }) + (Rm.kind === 'elite' ? ' · ' + tr('Élite') : Rm.kind === 'fontaine' ? ' · ' + tr('Fontaine') : ''));
    // le chemin de l'étage : un losange par salle, la couronne du gardien au bout ; les reliques en médaillons (rouges du diable, bleus de l'ange, dorés de la boutique)
    const pk = S.run.floor + ':' + S.run.room + ':' + Rm.kind, rk = Object.keys(S.run.relics).join();
    // la carte de l'étage : les salles déjà traversées (leur dieu ou leur sorte), la salle où tu es, celles qui restent, le gardien ; les portes offertes en branches
    const mk = pk + ':' + Rm.phase + ':' + Rm.doors.length;
    if (mk !== hudPath) { hudPath = mk; const m = floorOf(S.run.floor).rooms + 1, SYM = { fontaine: '≈', boutique: '◆', diable: '▼', ange: '✦', defi: '✕', maudite: '☠', secrete: '?', elite: '◉', mini: '♜', boss: '♛' };
      if (!mapRooms.length) mapRooms.push({ k: Rm.kind, r: Rm.reward });
      const node = (o, cls) => `<span class="${cls}" style="--c:${HEX(REWARD_COLOR[o.k] ?? REWARD_COLOR[o.r])}">${SYM[o.k] || ''}</span>`;
      let h = mapRooms.map((o, i) => node(o, i === mapRooms.length - 1 ? 'now' : 'done')).join('<em></em>');
      if (Rm.phase === 'doors' && Rm.kind !== 'boss') h += '<em></em><span class="fork">' + Rm.doors.map(D => node({ k: D.kind === 'combat' ? '' : D.kind, r: D.reward }, 'opt')).join('') + '</span>';
      for (let i = mapRooms.length + (Rm.phase === 'doors' ? 1 : 0); i < m; i++) h += '<em></em><span class="next"></span>';
      if (Rm.kind !== 'boss') h += `<em></em><span class="boss">${SYM.boss}</span>`;
      $('ruPath').innerHTML = h; }
    if (rk !== hudRel) { hudRel = rk; const own = S.run.relics, sy = new Set(); for (const Y of Object.values(SYNERGIES)) if (own[Y.a] && own[Y.b]) { sy.add(Y.a); sy.add(Y.b); }
      $('ruRelics').innerHTML = Object.keys(own).map(id => `<span class="p-${RELICS[id].pool || 'normal'}${sy.has(id) ? ' syn' : ''}" title="${esc(tr(RELICS[id].nom))} : ${esc(tr(RELICS[id].txt))}">${esc(tr(RELICS[id].nom)[0])}</span>`).join(''); }
    if (H.hp < hudHp2) { const p = document.querySelector('.ruPlate'); p.classList.remove('hit'); void p.offsetWidth; p.classList.add('hit'); } hudHp2 = H.hp;
    $('ruDust').innerHTML = `<i class="ruGem"></i>${S.run.dust}` + (S.run.titan ? ` <i class="ruShard"></i>${S.run.titan}` : '') + (S.run.keys ? ` <i class="ruKey"></i>${S.run.keys}` : '');
    $('ruWave').textContent = '';
    const nf = Rm.phase === 'fight' && Rm.kind !== 'boss' ? S.foes.length : 0; $('ruFoes').hidden = !nf; if (nf) $('ruFoes').innerHTML = `<i></i><b>${nf}</b><small>${esc(tr('{n} statues', { n: nf }).replace(/^\S+\s*/, ''))}</small>`;
    const B = S.foes.find(F => FOES[F.type].boss) || S.foes.find(F => F.mini);
    show('ruBoss', !!B);
    if (B) { const bf = B.hp / B.max; bossLag = Math.max(bf, bossLag - dt * 0.3); $('ruBossN').textContent = tr(FOES[B.type].nom) + (B.mini ? ' ' + tr(B.mini) : '') + (B.awake ? ' · ' + tr(FOES[B.type].fem ? 'éveillée' : 'éveillé') : '') + (B.gold ? ' · ' + tr(FOES[B.type].fem ? 'dorée' : 'doré') : ''); $('ruBossIn').style.width = bf * 100 + '%'; $('ruBossLag').style.width = bossLag * 100 + '%'; } else bossLag = 1;
    let door = null; if (Rm.phase === 'doors') for (const D of Rm.doors) if (!door || Math.hypot(D.x - H.x, D.z - H.z) < Math.hypot(door.x - H.x, door.z - H.z)) door = D;
    const near = door && Math.hypot(door.x - H.x, door.z - H.z) < 6 ? (door.kind === 'floor' && FLOORS[door.to].depth < 4 ? null : DOOR_NAME[door.kind === 'mini' ? 'mini' : door.reward] || (GODS[door.reward] && GODS[door.reward].titre)) : null;
    if (H.orbit > S.f) for (let k = 0; k < 4; k++) { const a = S.f * 0.12 + k * Math.PI / 2; spark(H.x + Math.sin(a) * 1.7, 1.0, H.z + Math.cos(a) * 1.7, 5, 0.8, [0.75, 0.5, 1]); puff(H.x + Math.sin(a) * 1.7, 0.9, H.z + Math.cos(a) * 1.7, 1, [0.22, 0.16, 0.3], 0.3, 0.35); }   // les lames d'ombre de Skia
    if (H.dance > S.f && S.f % 4 === 0) puff(H.x, 0.4, H.z, 3, [0.85, 0.6, 1], 3, 0.4);   // la danse d'Ione
    const dk = near && door && (door.kind === 'mini' ? 'mini' : GODS[door.reward] ? 'god' : door.reward), dt2 = Rm.phase === 'doors' && dk && DOOR_TXT[dk] ? tr(DOOR_TXT[dk]) + (dk === 'god' ? (door.holy ? '. ' + tr('Salle consacrée : {t}. Bienfait au moins rare.', { t: tr(HOLY_TXT[door.reward]) }) : ' : ' + tr(GODS[door.reward].txt)) : '') : '';
    if ($('ruPromptD').textContent !== dt2) $('ruPromptD').textContent = dt2;
    $('ruPrompt').textContent = Rm.phase === 'reward' && Rm.orb ? tr(({ fontaine: 'Bois à la fontaine', boutique: 'Entre dans la boutique', diable: 'Écoute le diable', ange: 'Prie devant l\'autel', secrete: 'Ouvre le coffre secret' })[Rm.kind] || 'Prends l\'offrande') : Rm.phase === 'doors' ? (near ? tr(near) : door && door.kind === 'floor' && Math.hypot(door.x - H.x, door.z - H.z) < 6 ? tr('Vers {f}', { f: tr(FLOORS[door.to].nom) }) : tr('Choisis ta porte')) : '';
    flashHurt = Math.max(0, flashHurt - dt * 2.5); $('ruHurt').style.opacity = String(Math.min(1, flashHurt * (set.calm ? 0.25 : 0.7) + (f < 0.3 && f > 0 ? 0.25 + 0.1 * Math.sin(tick * 5) : 0)));
    slowVis = S.slow > 0 ? Math.min(1, slowVis + dt * 6) : Math.max(0, slowVis - dt * 2); $('ruVig').style.opacity = String(slowVis * (set.calm ? 0.4 : 1));
    if (endT > 0 && scr === 'play') {
      endT += dt;
      if (cine && endT > 2.2) cineStep(dt);
      if (!cine && endT > (S.won ? 3 : 2.2)) { scr = 'end'; show('ruEnd', true); show('ruHud', false); $('ruAgain').focus(); }
    }
  }

  // ---- le fondu d'une salle à l'autre
  function stepFade(dt) {
    if (!fadeDir) return;
    fade = Math.max(0, Math.min(1, fade + fadeDir * dt * (fadeDir > 0 ? 1.6 : 2.2)));
    $('ruFade').style.opacity = String(fadeDir > 0 ? Math.max(0, (fade - 0.62) / 0.38) ** 1.5 : fade);
    // try : si la salle ne se construit pas, le fondu repart quand même (sinon l'écran reste noir pour toujours)
    if (fadeDir > 0 && fade >= 1) { fadeDir = -1; try { nextRoom(S); onEvents(); if (!S.won) enterVisual(); paintBless(); } catch (e) { console.error('[rupture] salle', e); } }
    else if (fadeDir < 0 && fade <= 0) fadeDir = 0;
  }

  // ---- la taille de l'image et la qualité qui s'ajuste toute seule
  let dynPR = Q.pr, ftAvg = 16, ftN = 0, load = 0, ivAvg = 16.7, lastRaw = 0, calm = 0;
  // la qualité automatique, par marches : 1 moins d'ombres dans la foule, puis moins de pixels, 2 sans halo, 3 ombre du soleil plus petite ; on remonte après 4 s de calme
  function setLoad(l) { const was = load >= 3; load = l; if (was !== load >= 3) { sun.shadow.mapSize.setScalar(Q.shadowSize / (load >= 3 ? 2 : 1)); sun.shadow.map?.dispose(); sun.shadow.map = null; } }
  function autoQ() {
    const busy = ftAvg > 12 || ivAvg > 19.5, easy = ftAvg < 7 && ivAvg < 17.6, minPR = Math.min(Q.pr, 0.8);   // ivAvg : le vrai temps entre deux images (la carte graphique comprise)
    if (busy) { calm = 0; if (!load) setLoad(1); else if (dynPR > minPR + 1e-3) dynPR = Math.max(minPR, dynPR - (ivAvg > 25 ? 0.2 : 0.1)); else if (load < 3) setLoad(load + 1); }
    else if (easy && ++calm >= 4) { calm = 0; if (load >= 2) setLoad(load - 1); else if (dynPR < Q.pr - 1e-3) dynPR = Math.min(Q.pr, dynPR + 0.1); else if (load) setLoad(0); }
    else if (!easy) calm = 0;
  }
  function resize(force) {
    const w = Math.max(1, view.clientWidth), h = Math.max(1, view.clientHeight), pr = Math.min(window.devicePixelRatio || 1, 2) * dynPR;
    if (!force && cv.__w === w && cv.__h === h && cv.__pr === pr) return;
    cv.__w = w; cv.__h = h; cv.__pr = pr;
    R.setPixelRatio(pr); R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); bloom.resolution.set(w * pr / 2, h * pr / 2); }
  }

  // NeoDex dit à la vue si elle est affichée (classe « on ») ; tant qu'il n'a rien dit, on considère qu'elle l'est
  let seenVis = false; new MutationObserver(() => { seenVis = true; }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  const shown = () => document.visibilityState === 'visible' && (document.body.classList.contains('on') || !seenVis);
  let wasShown = true, botFn = null;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!shown()) { if (wasShown) { wasShown = false; audio.stop(); } last = now; lastRaw = 0; return; }   // cachée : rien ne tourne, rien ne se dessine
    if (!wasShown) { wasShown = true; if (scr !== 'title') audio.start(); if (scr === 'play') togglePause(); }
    const t0 = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000); last = now; tick += dt;
    resize();
    const pad = readPad();
    let alpha = 1;
    if (scr === 'play' && S && !fadeDir) {
      acc += dt; let n = 0;
      while (acc >= 1 / HZ && n < 6 && scr === 'play') {
        lastI = botFn ? { ...NOIN, ...botFn(S) } : readInput(pad);
        hero.prev.x = S.hero.x; hero.prev.z = S.hero.z; for (const F of S.foes) { const f = foes.get(F.id); if (f) { f.prev.x = F.x; f.prev.z = F.z; } }
        step(S, lastI); acc -= 1 / HZ; n++;
        onEvents();
        if (S.hub) hubTick(lastI);
      }
      if (n >= 6) acc = 0;
      alpha = Math.min(1, acc * HZ);
      audio.setCombat(S.foes.some(F => F.st !== 'spawn'));
    } else if (scr === 'play' && S) { alpha = 1; }
    stepFade(dt);
    if (S && hero) syncFigures(alpha, dt);
    else if (menuHero) { menuHero.ph += dt; applyPose(menuHero, heroPose({ st: 'free', t: 0, shield: true }, WEAPONS[menuHero.weapon], tick, 0, 0), Math.min(1, dt * 8)); updateScarf(menuHero, Math.min(dt, 1 / 30), wind.set(Math.sin(tick * 0.7) * 2, 0, 3)); }
    if (gal) galUpdate(dt);
    camUpdate(dt);
    const sdt = scr === 'pause' || scr === 'choice' ? 0 : dt;
    room.update(dt, tick); shards.update(sdt); dust.update(sdt); sparks.update(sdt); rings.update(sdt); bolts.update(dt);
    hud(dt);
    if (composer && load < 2) composer.render(dt); else R.render(scene, cam);
    // la qualité automatique : si une image prend trop longtemps, on calcule moins de pixels (et plus quand ça va)
    ftAvg = ftAvg * 0.95 + (performance.now() - t0) * 0.05;
    // pas de resize ici : changer la taille du canevas après l'avoir dessiné l'efface, d'où un écran noir d'une image ; resize() au début de l'image suivante s'en charge
    if (lastRaw && now - lastRaw < 100) ivAvg = ivAvg * 0.95 + (now - lastRaw) * 0.05; lastRaw = now;
    if (++ftN % 60 === 0) autoQ();
  }
  paintMenu();
  requestAnimationFrame(frame);
  ctx.onOpen?.(() => cv.focus());

  // ---- pour les essais automatiques (test-neodex.js) : lire l'état, avancer, capturer
  cv.__state = () => ({ scr, f: S?.f ?? 0, hp: S?.hero.hp, room: S?.run.room, phase: S?.room.phase, kind: S?.room.kind, foes: S?.foes.map(F => [F.type, F.st, F.hp]) || [], won: !!S?.won, lost: !!S?.lost,
    shards: shards.count(), moving: shards.moving(), calls: R.info.render.calls, tris: R.info.render.triangles, pr: dynPR, load, iv: Math.round(ivAvg * 10) / 10, ft: Math.round(ftAvg * 10) / 10, hash: S ? stateHash(S) : 0, dust: prog.dust });
  cv.__ru = { get S() { return S; }, primary, pickBless, buy, toAtelier, toTitle, book: () => openBook(), prog: () => prog,
    newRun: (s, meta) => { dbgStart = meta?.start; if (meta) { meta = { ...meta }; delete meta.start; if (meta.up) { prog.upOf[meta.hero || prog.hero] = meta.up; delete meta.up; } var dbgMode = meta.mode2; delete meta.mode2; prog = Object.assign(prog, meta); } startRun(s, false, dbgMode); scr = 'play'; show('ruTitle', false); show('ruEnd', false); show('ruChoice', false); show('ruHud', true); },
    step: (n, I = {}) => { for (let i = 0; i < n; i++) { hero.prev.x = S.hero.x; hero.prev.z = S.hero.z; step(S, { ...NOIN, ...I }); onEvents(); if (S.hub) hubTick({ ...NOIN, ...I }); } },
    render: dt => { stepFade(dt); if (S && hero) syncFigures(1, dt); camUpdate(dt); shards.update(dt); dust.update(dt); sparks.update(dt); rings.update(dt); bolts.update(dt); room.update(dt, tick += dt); hud(dt); },
    set bot(f) { botFn = f; }, get scr() { return scr; }, win: () => { S.won = true; endRun(true); }, get cine() { return cine && cine.k; }, look: (p, t) => { camHold = p ? [new THREE.Vector3(...p), new THREE.Vector3(...t)] : null; },
    shot: (q = 0.85) => { if (composer) composer.render(0); else R.render(scene, cam); return cv.toDataURL('image/jpeg', q); }, setQuality };
  view.dataset.selfcheck = 'ok';
}
