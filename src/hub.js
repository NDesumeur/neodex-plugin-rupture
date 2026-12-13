// Le sanctuaire : le monde entre deux descentes. Pas de menu : on y marche, on s'approche d'une statue, d'une arme, d'une stèle.
// Ce fichier ne fait que les objets en 3D et la liste des « stations » (position, rayon) ; main.js décide de ce qu'elles font.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeHero, heroPose, applyPose } from './render/figures.js';
import { stoneMat, goldMat } from './render/marble.js';
import { doorAngle } from './sim/sim.js';
import { CHARS, WEAPONS, heroArmes, UPGRADES, FERVEUR } from './sim/data.js';

export const HUB_R = 12;
// tout ce qui ne bouge pas est fondu en un seul objet par matériau : 779 objets (et autant d'ombres) deviennent une soixantaine
function mergeStatic(g, keep) {
  g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), by = new Map(), drop = [];
  g.traverse(o => {
    if (!o.isMesh) return; for (let p = o; p && p !== g; p = p.parent) if (keep.has(p)) return;
    let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    (by.get(o.material) || by.set(o.material, []).get(o.material)).push(geo); drop.push(o);
  });
  for (const o of drop) { o.removeFromParent(); }
  for (const [m, list] of by) { const geo = mergeGeometries(list); list.forEach(x => x.dispose()); if (!geo) continue; const M = new THREE.Mesh(geo, m); M.castShadow = M.receiveShadow = !(m.transparent); M.matrixAutoUpdate = false; g.add(M); }
}
const at = (deg, r) => [Math.sin(deg * Math.PI / 180) * r, Math.cos(deg * Math.PI / 180) * r];   // 0° = le sud (l'entrée), 180° = le nord (le portail)

export function makeHub(scene) {
  const top = new THREE.Group(); scene.add(top); top.visible = false;
  const marble = stoneMat('marbre', { seed: 31 }), dark = stoneMat('noir', { seed: 32 }), gold = goldMat();
  const glowM = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  let parts = new THREE.Group(); top.add(parts);
  const fixed = new THREE.Group(); top.add(fixed);
  const add = (g, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const pedestal = (g, x, z, r = 0.7) => { add(g, new THREE.CylinderGeometry(r, r * 1.12, 0.5, 28), marble, x, 0.25, z); const t = add(g, new THREE.TorusGeometry(r * 1.02, 0.04, 6, 40), gold, x, 0.5, z); t.rotation.x = Math.PI / 2; };

  // la descente, au nord : un voile de lumière qui respire dans la grande porte du temple, et un cercle au sol devant elle
  const portal = { x: 0, z: -(HUB_R + 1.1) };
  const veil = add(fixed, new THREE.PlaneGeometry(2.3, 3.6), glowM(0xffd98a), 0, 1.8, portal.z); veil.castShadow = false;
  const well = add(fixed, new THREE.RingGeometry(1.0, 1.5, 48), glowM(0xffc860), 0, 0.02, -HUB_R + 0.9); well.rotation.x = -Math.PI / 2; well.castShadow = false;
  // le pupitre du Codex, au sud, derrière l'entrée : un livre ouvert qui luit
  const codex = { x: 0, z: 10 };
  add(fixed, new THREE.CylinderGeometry(0.18, 0.3, 1.1, 12), marble, codex.x, 0.55, codex.z);
  const desk = add(fixed, new THREE.BoxGeometry(1.1, 0.08, 0.75), dark, codex.x, 1.15, codex.z); desk.rotation.x = 0.35;
  const book = add(fixed, new THREE.PlaneGeometry(0.95, 0.6), glowM(0xfff1c8), codex.x, 1.21, codex.z - 0.02); book.rotation.x = -Math.PI / 2 + 0.35; book.castShadow = false;
  // les Moires : un obélisque à trois gemmes, l'allumée dit la difficulté
  const moires = { x: at(98, 7.2)[0], z: at(98, 7.2)[1] };
  add(fixed, new THREE.CylinderGeometry(0.22, 0.5, 3.2, 4), dark, moires.x, 1.6, moires.z);
  const gems = [0x7fd0ff, 0xffd27a, 0xff4a5a].map((c, i) => { const m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.2 }); return add(fixed, new THREE.OctahedronGeometry(0.2), m, moires.x, 1.5 + i * 0.6, moires.z); });

  let st = [], spin = [], flames = [], statues = [];
  // build(prog, helpers) : refait les statues, armes, stèles et braises selon la progression
  function build(prog, h) {
    top.remove(parts); parts.traverse(o => o.geometry?.dispose()); parts = new THREE.Group(); top.add(parts);
    st = [{ kind: 'portal', x: 0, z: -HUB_R + 0.9, r: 1.9 }, { kind: 'codex', x: codex.x, z: codex.z - 0.6, r: 1.6 }, { kind: 'mode', x: moires.x, z: moires.z, r: 1.7 }];
    spin = []; flames = []; statues = [];
    // les héros, à l'ouest : chacun sur son socle, tourné vers le centre ; celui qu'on joue a laissé son socle vide
    Object.keys(CHARS).forEach((id, i, all) => {
      const [x, z] = at(226 + i * (120 / (all.length - 1)), 10.6); pedestal(parts, x, z);   // 13 héros, entre la porte du Panthéon et le Codex
      st.push({ kind: 'hero', id, x, z, r: 1.15 });
      if (id === prog.hero) { const g = add(parts, new THREE.RingGeometry(0.5, 0.66, 32), glowM(0xffd24a), x, 0.52, z); g.rotation.x = -Math.PI / 2; return; }
      const F = makeHero(h.wpnFor(id), id); F.root.position.set(x, 0.5, z); F.root.rotation.y = Math.atan2(-x, -z);
      if (!h.heroOpen(id)) F.mat.color.setHex(0x3a3640);
      applyPose(F, heroPose({ st: 'free', t: 0, shield: true }, WEAPONS[h.wpnFor(id)], 0, 0, 0), 1);
      parts.add(F.root); statues.push(F);
    });
    // les armes du héros, au nord-est : chacune flotte au-dessus de son socle ; celle qu'il porte n'y est plus
    heroArmes(prog.hero).forEach((w, i) => {
      const [x, z] = at(118 + i * 15, 7.6); pedestal(parts, x, z, 0.5);   // en retrait : la porte de la Relève est derrière
      st.push({ kind: 'wpn', id: w, x, z, r: 1.4 });
      if (w === prog.weapon) return;
      const F = makeHero(w, prog.hero), W = F.wpn; W.removeFromParent(); W.scale.setScalar((F.root.scale.x || 1) * 1.8); W.position.set(x, 1.55, z); W.rotation.set(0, 0, Math.PI);
      if (!h.owns(w)) W.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.color?.multiplyScalar(0.3); } });
      parts.add(W); spin.push(W);
    });
    // l'Atelier, à l'est : une stèle par amélioration, une pastille d'or par niveau acheté
    Object.entries(UPGRADES).forEach(([id, U], i, all) => {
      const [x, z] = at(14 + i * (60 / (all.length - 1)), 10.2), lv = h.up()[id] || 0;
      add(parts, new THREE.BoxGeometry(0.55, 1.5, 0.28), marble, x, 0.75, z).rotation.y = Math.atan2(-x, -z);
      const cap = add(parts, new THREE.BoxGeometry(0.62, 0.1, 0.34), lv >= U.cost.length ? gold : dark, x, 1.55, z); cap.rotation.y = Math.atan2(-x, -z);
      for (let k = 0; k < U.cost.length; k++) { const p = add(parts, new THREE.SphereGeometry(0.045, 8, 6), k < lv ? gold : dark, 0, 0, 0); const a = Math.atan2(-x, -z), u = (k - (U.cost.length - 1) / 2) * 0.11; p.position.set(x + Math.cos(a) * u - Math.sin(a) * 0.15, 1.25, z - Math.sin(a) * u - Math.cos(a) * 0.15); }
      st.push({ kind: 'up', id, x, z, r: 1.0 });
    });
    // la Ferveur, au nord-est près des Moires : huit braseros, la flamme grandit avec le niveau choisi
    FERVEUR.forEach((c, i) => {
      const [x, z] = at(82 + i * 4.6, 10.4), lv = h.fvLevel(i);
      add(parts, new THREE.CylinderGeometry(0.32, 0.18, 0.5, 16), dark, x, 0.25, z);
      const fl = add(parts, new THREE.ConeGeometry(0.22, 0.7, 10), glowM(0xff8a3a), x, 0.8, z); fl.castShadow = false; fl.visible = lv > 0; fl.scale.setScalar(0.6 + lv * 0.35); flames.push(fl);
      st.push({ kind: 'fv', id: i, x, z, r: 0.85 });
    });
    // l'enclume de maîtrise, près des armes : trois clous d'or, un par niveau de maîtrise de l'arme portée
    { const [x, z] = at(165, 7.5), m = h.mast(), a = Math.atan2(-x, -z);
      add(parts, new THREE.CylinderGeometry(0.32, 0.42, 0.6, 8), dark, x, 0.3, z);
      add(parts, new THREE.BoxGeometry(0.95, 0.28, 0.42), dark, x, 0.74, z).rotation.y = a;
      add(parts, new THREE.BoxGeometry(0.8, 0.04, 0.36), gold, x, 0.9, z).rotation.y = a;
      for (let k = 0; k < 3; k++) add(parts, new THREE.SphereGeometry(0.06, 8, 6), k < m ? gold : marble, x + Math.cos(a) * (k - 1) * 0.22, 0.97, z - Math.sin(a) * (k - 1) * 0.22);
      st.push({ kind: 'mast', x, z, r: 1.3 }); }
    // 0.10 : les deux portes des modes sont les grandes portes d'or du fond, de part et d'autre du portail (elles s'ouvrent une fois achetées)
    [['releve', 0], ['pantheon', 2]].forEach(([id, slot]) => { const a = doorAngle(slot); st.push({ kind: 'door', id, slot, x: Math.sin(a) * (HUB_R - 1.2), z: Math.cos(a) * (HUB_R - 1.2), r: 1.6 }); });
    mergeStatic(parts, new Set([...spin, ...flames]));
    gems.forEach((g, i) => { g.material.emissiveIntensity = i === ['histoire', 'normal', 'mythe'].indexOf(prog.mode || 'normal') ? 2.2 : 0.15; });
  }
  // les collisions : les socles, stèles et braseros arrêtent le héros (comme des colonnes, sans en dessiner)
  const colliders = () => st.filter(s => s.kind !== 'portal' && s.kind !== 'door').map(s => [s.x, s.z, s.kind === 'up' ? 0.4 : s.kind === 'fv' ? 0.35 : s.kind === 'codex' ? 0.45 : s.kind === 'mast' ? 0.5 : 0.62, 1]);
  function update(dt, tick) {
    if (!top.visible) return;
    veil.material.opacity = 0.45 + Math.sin(tick * 2) * 0.15; well.material.opacity = 0.5 + Math.sin(tick * 2 + 1) * 0.2; book.material.opacity = 0.6 + Math.sin(tick * 1.3) * 0.15;
    spin.forEach((W, i) => { W.rotation.y = tick * 0.8 + i; W.position.y = 1.55 + Math.sin(tick * 1.6 + i) * 0.08; });
    flames.forEach((f, i) => { f.scale.y = f.scale.x * (1 + Math.sin(tick * 9 + i * 1.7) * 0.12); });
  }
  return { top, build, update, colliders, get stations() { return st; }, portal, show(v) { top.visible = v; } };
}
