// Les statues : le héros et les ennemis, construits par le code (profils tournés, formes extrudées), avec un squelette simple
// (bassin, buste, tête, bras, jambes) que les poses font bouger. Les visages sont des masques lisses : pas d'yeux, la posture parle.
import * as THREE from 'three';
import { AFFIXES, FOES } from '../sim/data.js';
import { stoneMat, goldMat, bronzeMat, clothMat } from './marble.js';

const V2 = THREE.Vector2;
const lerp = (a, b, t) => a + (b - a) * t;

// un membre : un profil tourné qui s'affine, arrondi aux deux bouts. Il pend de 0 à -L
function limbGeo(L, r0, r1, seg = 14) {
  const pts = [], n = 12;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), r = lerp(r0, r1, t) * Math.pow(Math.sin(Math.PI * (0.03 + 0.94 * t)), 0.32) + (i === 0 || i === n - 1 ? 0.0001 : 0);
    pts.push(new V2(Math.max(0.0001, r), -t * L)); }
  // un léger galbe (le muscle) vers le haut du membre
  for (let i = 1; i < n - 1; i++) { const t = i / (n - 1); pts[i].x *= 1 + 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.6)); }
  return new THREE.LatheGeometry(pts.reverse(), seg);
}
// un volume tourné à partir d'une liste [rayon, hauteur]
const lathe = (prof, seg = 20) => new THREE.LatheGeometry(prof.map(([r, y]) => new V2(Math.max(0.0001, r), y)), seg);

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
const joint = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// la lame du glaive : une feuille extrudée, biseautée
function bladeGeo(L = 0.78, W = 0.085) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(W * 1.2, L * 0.25, W * 1.3, L * 0.62, 0, L); s.bezierCurveTo(-W * 1.3, L * 0.62, -W * 1.2, L * 0.25, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 16 });
  g.translate(0, 0, -0.006); return g;
}

// ---- le squelette commun. s : la taille (1 = 1,8 m)
function rig(s, matBody, o = {}) {
  const root = new THREE.Group(), J = {};
  const body = joint(root, 0, 0, 0); body.scale.setScalar(s);
  J.hips = joint(body, 0, 0.98, 0);
  // bassin
  mesh(lathe([[0.001, -0.16], [0.15, -0.14], [0.19, -0.04], [0.17, 0.06], [0.001, 0.08]]), matBody, J.hips).scale.set(1, 1, 0.72);
  J.torso = joint(J.hips, 0, 0.06, 0);
  // buste : de la taille aux épaules, aplati d'avant en arrière
  const chest = mesh(lathe([[0.001, 0], [0.15, 0.01], [0.16, 0.12], [0.2, 0.3], [0.225, 0.42], [0.235, 0.5], [0.2, 0.56], [0.09, 0.6], [0.001, 0.61]], 24), matBody, J.torso);
  chest.scale.set(o.broad ?? 1, 1, 0.66);
  mesh(lathe([[0.05, 0], [0.055, 0.1], [0.001, 0.11]], 12), matBody, J.torso, 0, 0.58, 0);
  J.head = joint(J.torso, 0, 0.7, 0.0);
  const head = mesh(new THREE.SphereGeometry(0.115, 28, 20), matBody, J.head, 0, 0.03, 0.01); head.scale.set(0.88, 1.12, 1);
  // un visage de statue : l'arête du nez, l'arcade, le menton (pas d'yeux : un masque lisse)
  const nose = mesh(new THREE.ConeGeometry(0.022, 0.07, 4), matBody, J.head, 0, 0.03, 0.112); nose.rotation.set(-0.25, Math.PI / 4, 0); nose.scale.set(0.8, 1, 0.55);
  const brow = mesh(new THREE.CapsuleGeometry(0.018, 0.1, 3, 8), matBody, J.head, 0, 0.065, 0.095); brow.rotation.z = Math.PI / 2; brow.scale.set(1, 1, 0.6);
  mesh(new THREE.SphereGeometry(0.05, 12, 8), matBody, J.head, 0, -0.065, 0.07).scale.set(1, 0.8, 0.9);
  // les pectoraux, les clavicules
  for (const sx of [-1, 1]) { const pec = mesh(new THREE.SphereGeometry(0.11, 16, 10), matBody, J.torso, sx * 0.09, 0.42, 0.075); pec.scale.set(1, 0.62, 0.45); }
  mesh(new THREE.CapsuleGeometry(0.035, 0.18, 3, 8), matBody, J.torso, 0, 0.53, 0.06).rotation.z = Math.PI / 2;
  // bras
  for (const side of [-1, 1]) {
    const k = side < 0 ? 'L' : 'R';
    const sh = J['sh' + k] = joint(J.torso, side * 0.24 * (o.broad ?? 1), 0.5, 0);
    mesh(new THREE.SphereGeometry(0.075, 16, 12), matBody, sh).scale.set(1.1, 1, 1);
    mesh(limbGeo(0.3, 0.068, 0.05), matBody, sh);
    const el = J['el' + k] = joint(sh, 0, -0.3, 0);
    mesh(new THREE.SphereGeometry(0.052, 12, 10), matBody, el);
    mesh(limbGeo(0.27, 0.054, 0.038), matBody, el);
    J['hand' + k] = joint(el, 0, -0.29, 0.01);
    mesh(new THREE.SphereGeometry(0.045, 12, 10), matBody, J['hand' + k]).scale.set(0.8, 1.1, 1.1);
    // jambes
    const th = J['th' + k] = joint(J.hips, side * 0.1, -0.06, 0);
    mesh(limbGeo(0.45, 0.1, 0.068), matBody, th);
    const kn = J['kn' + k] = joint(th, 0, -0.45, 0);
    mesh(new THREE.SphereGeometry(0.07, 12, 10), matBody, kn);
    mesh(limbGeo(0.44, 0.07, 0.045), matBody, kn);
    const foot = mesh(new THREE.CapsuleGeometry(0.045, 0.12, 4, 10), matBody, kn, 0, -0.45, 0.05); foot.rotation.x = Math.PI / 2;
  }
  return { root, body, J };
}

// un squelette sans corps (le Cœur) : les mêmes articulations, pour que les poses et l'apparition marchent pareil
function bare() {
  const root = new THREE.Group(), J = {}, body = joint(root, 0, 0, 0);
  J.hips = joint(body, 0, 0.98, 0); J.torso = joint(J.hips, 0, 0.06, 0);
  for (const k of ['head', 'shL', 'elL', 'shR', 'elR', 'thL', 'knL', 'thR', 'knR', 'handL', 'handR']) J[k] = joint(J.torso, 0, 0, 0);
  return { root, body, J };
}

// une jupe plissée (chiton) : un cône tourné dont le bord ondule
function skirtGeo(r0, r1, h) {
  const g = new THREE.CylinderGeometry(r0, r1, h, 40, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), t = (h / 2 - y) / h, k = 1 + 0.06 * t * Math.sin(a * 16);
    p.setXYZ(i, x * k, y, z * k); }
  g.computeVertexNormals(); return g;
}

// ---- le héros
// les trois héros : Ilias (marbre blanc, laurier, écharpe rouge), Néréa (fine, veines bleues, diadème et tresse, écharpe bleue),
// Thoros (large, marbre noir veiné d'or, casque à crête, deux épaulières, écharpe pourpre)
// l'apparence de chaque héros : la pierre (et la couleur de ses veines), la taille, la carrure, la coiffe (st : celle d'Ilias, de Néréa ou de Thoros), l'armure, l'écharpe
export const HERO_LOOK = {
  ilias: { scarf: 0xb3171d }, nerea: { scarf: 0x1f6fd0, st: 'nerea', seed: 4.2, vein: 0x4f7fc8, scale: 0.96, broad: 0.86 }, thoros: { scarf: 0x6a2a96, st: 'thoros', stone: 'noir', seed: 5.3, scale: 1.07, broad: 1.16, armor: 'bronze' },
  kassia: { scarf: 0x2aa88a, st: 'nerea', seed: 8.1, vein: 0x2ac0a0, scale: 0.97, broad: 0.88 },
  brontes: { scarf: 0x8a5a2a, st: 'thoros', stone: 'noir', seed: 2.2, vein: 0xff7a2a, scale: 1.18, broad: 1.3, armor: 'bronze' },
  ione: { scarf: 0xc8307a, st: 'nerea', seed: 6.6, vein: 0xd84a9a, scale: 0.94, broad: 0.82 },
  lycos: { scarf: 0x4a6a2a, st: 'lycos', seed: 3.9, vein: 0x6a8a3a, scale: 1.02, broad: 1.02, armor: 'bronze' },
  meroe: { scarf: 0x5a2a8a, st: 'nerea', stone: 'noir', seed: 7.4, vein: 0xb07aff, scale: 0.98, broad: 0.88 },
  aster: { scarf: 0xf0e0a0, st: 'ilias', seed: 9.9, vein: 0xffd24a, scale: 1.01, broad: 1 },
  skia: { scarf: 0x1a1a1a, st: 'thoros', stone: 'noir', seed: 1.1, vein: 0x9fd8ff, scale: 0.98, broad: 0.95 },
  pyrrha: { scarf: 0xff5a1a, st: 'nerea', stone: 'noir', seed: 12.1, vein: 0xff6a20, scale: 1.0, broad: 0.92, armor: 'bronze' },
  orion: { scarf: 0x2a3a8a, st: 'ilias', seed: 13.4, vein: 0x9ab8ff, scale: 1.04, broad: 1.0 },
  eurydice: { scarf: 0xd8e8f0, st: 'nerea', seed: 14.7, vein: 0x7fd0ff, scale: 0.95, broad: 0.84 },
};
const NEW_WPN = ['brandon', 'chakram', 'faucille', 'javelots', 'massue', 'fronde', 'voilee', 'lyre', 'asphodele'];
const WHO_OF = { glaive: 'ilias', lance: 'ilias', marteau: 'ilias', dagues: 'nerea', arc: 'nerea', fouet: 'nerea', labrys: 'thoros', cestes: 'thoros', trident: 'thoros' };
// 0.10 : les 21 armes des dix premiers héros (chaque héros a ses trois armes à lui). hand : ce que tient la main gauche
const NEW2 = { hache_bris: 'shield', kopis: 'shield', aiguilles: 'none', eventails: 'dual', ancre: 'none', sceptre: 'none', tenailles: 'shield', pilon: 'shield', thyrse: 'none', cymbales: 'dual',
  griffes: 'dual', crocs: 'dual', epieu: 'none', sistre: 'none', baton_serpent: 'none', aile: 'shield', encensoir: 'shield', miroir: 'shield', serpes: 'dual', aiguillon: 'none', chaine: 'none' };
const glow = (c, e, k = 1.8) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: k });
// construit l'arme pendue sous la main (-y = vers l'avant quand le bras est tendu) ; rend la pièce qui laisse la traînée et la longueur
function buildNew2(weapon, w, gold, bronze) {
  const M = (g, m, x, y, z) => mesh(g, m, w, x, y, z), cyl = (r1, r2, h, n = 8) => new THREE.CylinderGeometry(r1, r2, h, n);
  let b, tip = -0.9;
  switch (weapon) {
    case 'hache_bris': M(cyl(0.022, 0.026, 0.8), bronze, 0, -0.32, 0); b = M(new THREE.CylinderGeometry(0.24, 0.24, 0.025, 24, 1, false, -0.8, 1.6), gold, 0.03, -0.72, 0); b.rotation.set(0, 0, Math.PI / 2); M(cyl(0.035, 0.035, 0.12), bronze, 0, -0.72, 0); tip = -0.95; break;
    case 'kopis': b = M(bladeGeo(0.66, 0.1), gold, 0.03, -0.1, 0); b.rotation.set(Math.PI, 0, -0.22); tip = -0.75; break;
    case 'aiguilles': for (const k of [-1, 0, 1]) { const n = M(cyl(0.005, 0.002, 0.3, 4), gold, k * 0.03, -0.2, 0); n.rotation.z = k * 0.18; } b = M(new THREE.SphereGeometry(0.012, 4, 3), gold, 0, -0.35, 0); tip = -0.36; break;
    case 'eventails': b = M(new THREE.CylinderGeometry(0.3, 0.3, 0.012, 20, 1, false, -0.85, 1.7), gold, 0, -0.05, 0); b.rotation.set(Math.PI / 2, 0, Math.PI); for (const a of [-0.7, -0.35, 0, 0.35, 0.7]) { const r = M(cyl(0.005, 0.005, 0.3, 3), bronze, Math.sin(a) * 0.15, -0.05 - Math.cos(a) * 0.15, 0.01); r.rotation.z = -a; } tip = -0.35; break;
    case 'ancre': for (let i = 0; i < 4; i++) M(new THREE.TorusGeometry(0.035, 0.009, 5, 10), bronze, 0, -0.05 - i * 0.07, 0).rotation.y = i % 2 * Math.PI / 2;
      { const n = stoneMat('noir', { seed: 5 }); M(cyl(0.03, 0.03, 0.6), n, 0, -0.6, 0); M(new THREE.BoxGeometry(0.32, 0.04, 0.04), n, 0, -0.38, 0); b = M(new THREE.TorusGeometry(0.22, 0.035, 6, 20, Math.PI), n, 0, -0.9, 0); b.rotation.z = Math.PI; for (const sx of [-1, 1]) M(new THREE.ConeGeometry(0.05, 0.12, 5), gold, sx * 0.22, -0.88, 0); } tip = -1.12; break;
    case 'sceptre': M(cyl(0.016, 0.02, 1.1), gold, 0, -0.45, 0); b = M(new THREE.SphereGeometry(0.075, 14, 10), glow(0xbfe4ff, 0x4aa8ff, 1.6), 0, -1.05, 0); M(new THREE.TorusGeometry(0.08, 0.01, 5, 18), gold, 0, -1.05, 0); tip = -1.1; break;
    case 'tenailles': for (const sx of [-1, 1]) { const a = M(new THREE.BoxGeometry(0.035, 0.75, 0.03), bronze, sx * 0.05, -0.38, 0); a.rotation.z = sx * 0.12; M(new THREE.BoxGeometry(0.08, 0.04, 0.04), bronze, sx * 0.1, -0.76, 0); } b = M(new THREE.SphereGeometry(0.04, 8, 6), gold, 0, -0.3, 0); tip = -0.8; break;
    case 'pilon': M(cyl(0.03, 0.03, 0.55), bronze, 0, -0.25, 0); b = M(cyl(0.14, 0.17, 0.42, 12), stoneMat('noir', { seed: 8 }), 0, -0.72, 0); M(new THREE.TorusGeometry(0.16, 0.02, 6, 20), glow(0xff8a30, 0xff4a10, 2), 0, -0.62, 0).rotation.x = Math.PI / 2; tip = -0.95; break;
    case 'thyrse': M(cyl(0.018, 0.02, 1.3, 7), clothMat(0x6a4a2a), 0, -0.4, 0); b = M(new THREE.ConeGeometry(0.06, 0.16, 8), gold, 0, -1.1, 0); b.rotation.x = Math.PI; M(new THREE.ConeGeometry(0.06, 0.16, 8), gold, 0, 0.3, 0);
      for (let i = 0; i < 6; i++) M(new THREE.SphereGeometry(0.022, 6, 4), clothMat(0x4a7a3a), Math.cos(i * 2) * 0.03, -0.2 - i * 0.13, Math.sin(i * 2) * 0.03); tip = -1.15; break;
    case 'cymbales': b = M(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 24), gold, 0, -0.12, 0); b.rotation.x = Math.PI / 2; M(new THREE.SphereGeometry(0.03, 8, 6), bronze, 0, -0.12, 0.01); tip = -0.27; break;
    case 'griffes': for (const k of [-1, 0, 1]) { const c = M(new THREE.ConeGeometry(0.012, 0.2, 5), gold, k * 0.032, -0.12, 0.03); c.rotation.set(Math.PI + 0.25, 0, k * 0.1); } b = M(new THREE.SphereGeometry(0.01, 4, 3), gold, 0, -0.22, 0.05); tip = -0.25; break;
    case 'crocs': b = M(new THREE.TorusGeometry(0.18, 0.02, 5, 16, Math.PI * 0.9), gold, 0.15, -0.12, 0); b.rotation.z = Math.PI * 0.95; b.scale.set(1, 1, 0.5); tip = -0.4; break;
    case 'epieu': M(cyl(0.02, 0.022, 1.6), clothMat(0x5a3a1e), 0, -0.4, 0); b = M(bladeGeo(0.32, 0.075), bronze, 0, -1.18, 0); b.rotation.x = Math.PI; M(new THREE.BoxGeometry(0.2, 0.025, 0.025), bronze, 0, -1.15, 0); tip = -1.5; break;
    case 'sistre': M(cyl(0.018, 0.018, 0.3), bronze, 0, -0.1, 0); b = M(new THREE.TorusGeometry(0.12, 0.014, 6, 20, Math.PI * 1.2), gold, 0, -0.38, 0); b.rotation.z = -Math.PI * 0.1;
      for (const y of [-0.32, -0.4, -0.48]) { M(new THREE.BoxGeometry(0.22, 0.008, 0.008), gold, 0, y, 0); for (const sx of [-1, 1]) M(new THREE.CylinderGeometry(0.02, 0.02, 0.005, 10), bronze, sx * 0.06, y, 0).rotation.z = Math.PI / 2; } tip = -0.5; break;
    case 'baton_serpent': M(cyl(0.02, 0.024, 1.5, 7), stoneMat('noir', { seed: 9 }), 0, -0.45, 0);
      for (let i = 0; i < 14; i++) M(new THREE.SphereGeometry(0.028, 6, 5), clothMat(0x3a6a3a), Math.cos(i * 0.9) * 0.04, -0.1 - i * 0.075, Math.sin(i * 0.9) * 0.04);
      b = M(new THREE.SphereGeometry(0.045, 8, 6), clothMat(0x3a6a3a), 0, -1.22, 0.03); b.scale.set(0.8, 1.4, 1); M(new THREE.SphereGeometry(0.01, 4, 3), glow(0xff3a3a, 0xff0000), 0.02, -1.25, 0.06); tip = -1.25; break;
    case 'aile': for (let i = 0; i < 7; i++) { const f = M(new THREE.SphereGeometry(0.06, 8, 5), glow(0xfffaf0, 0xffe8b0, 0.5), (i % 2 ? 0.02 : -0.02), -0.12 - i * 0.1, 0); f.scale.set(0.5 - i * 0.04, 1.6, 0.12); } b = M(new THREE.SphereGeometry(0.02, 4, 3), gold, 0, -0.8, 0); tip = -0.85; break;
    case 'encensoir': for (let i = 0; i < 5; i++) M(cyl(0.005, 0.005, 0.1, 3), gold, 0, -0.05 - i * 0.1, 0);
      b = M(new THREE.SphereGeometry(0.09, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), gold, 0, -0.55, 0); M(new THREE.SphereGeometry(0.05, 8, 6), glow(0xffc070, 0xff7a20, 2.2), 0, -0.57, 0); tip = -0.65; break;
    case 'miroir': M(cyl(0.018, 0.02, 0.25), bronze, 0, -0.1, 0); b = M(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 28), new THREE.MeshStandardMaterial({ color: 0xffe6a0, metalness: 1, roughness: 0.08 }), 0, -0.38, 0); b.rotation.x = Math.PI / 2;
      M(new THREE.TorusGeometry(0.16, 0.014, 6, 32), gold, 0, -0.38, 0); tip = -0.55; break;
    case 'serpes': M(cyl(0.016, 0.018, 0.18), bronze, 0, -0.06, 0); b = M(new THREE.TorusGeometry(0.17, 0.018, 5, 18, Math.PI), stoneMat('noir', { seed: 4 }), 0.17, -0.2, 0); b.rotation.z = Math.PI; b.scale.set(1, 1, 0.4); tip = -0.4; break;
    case 'aiguillon': M(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), gold, 0, -0.09, 0).rotation.x = Math.PI; b = M(cyl(0.008, 0.002, 1.0, 5), new THREE.MeshStandardMaterial({ color: 0xe8eef4, metalness: 0.9, roughness: 0.2 }), 0, -0.6, 0); tip = -1.1; break;
    case 'chaine': for (let i = 0; i < 8; i++) M(new THREE.TorusGeometry(0.03, 0.008, 5, 10), bronze, 0, -0.05 - i * 0.06, 0).rotation.y = i % 2 * Math.PI / 2;
      b = M(new THREE.OctahedronGeometry(0.08, 0), stoneMat('noir', { seed: 6 }), 0, -0.6, 0); tip = -0.65; break;
  }
  return { b, tip };
}
export function makeHero(weapon = 'glaive', who = 'ilias') {
  const L = HERO_LOOK[who] || HERO_LOOK.ilias, st = L.st || 'ilias', wh = WHO_OF[weapon] || st;   // wh : la main gauche suit l'arme (bouclier rond, seconde lame ou arc, bouclier-tour)
  const mat = stoneMat(L.stone || 'marbre', { seed: L.seed ?? 1.7 }), gold = goldMat(), bronze = bronzeMat();
  if (L.vein) { const u = mat.userData.u; u.uVein.value.set(L.vein); u.uVeinW.value = 0.09; }
  const F = rig(L.scale || 1, mat, { broad: L.broad || 1 }), J = F.J;
  mesh(skirtGeo(0.17, 0.27, st === 'nerea' ? 0.44 : 0.36), mat, J.hips, 0, st === 'nerea' ? -0.22 : -0.18, 0).scale.set(1, 1, 0.8);
  if (st === 'nerea') {   // un diadème d'or, des cheveux lisses, une longue tresse qui tombe dans le dos
    mesh(new THREE.SphereGeometry(0.122, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat, J.head, 0, 0.045, -0.012).scale.set(0.95, 1.05, 1.08);
    mesh(new THREE.TorusGeometry(0.112, 0.011, 6, 28, Math.PI * 1.3), gold, J.head, 0, 0.1, 0).rotation.set(Math.PI / 2, 0, Math.PI * 0.85);
    mesh(new THREE.OctahedronGeometry(0.025, 0), gold, J.head, 0, 0.115, 0.105);
    for (let i = 0; i < 7; i++) mesh(new THREE.SphereGeometry(0.034 - i * 0.003, 10, 8), mat, J.head, 0, 0.02 - i * 0.065, -0.13 - Math.min(i, 2) * 0.02);
    mesh(new THREE.TorusGeometry(0.02, 0.006, 5, 12), gold, J.head, 0, -0.43, -0.17).rotation.x = Math.PI / 2;
  } else if (st === 'thoros') {   // un casque fermé à crête d'or, une barbe sculptée
    mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, J.head, 0, 0.035, 0).scale.set(0.98, 1.12, 1.08);
    const crest = mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 20, Math.PI), clothMat(L.scarf), J.head, 0, 0.07, 0); crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1.25, 1.5);
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, 0.1, 0.06), gold, J.head, sx * 0.09, -0.02, 0.06);
    mesh(new THREE.SphereGeometry(0.07, 12, 8), mat, J.head, 0, -0.07, 0.07).scale.set(1, 1.1, 0.8);
    for (const k of ['L', 'R']) mesh(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold, J['sh' + k], 0, 0.02, 0).scale.set(1.15, 0.85, 1.05);
  }
  if (st === 'lycos') {   // Lycos : la tête d'un loup portée en capuche, la peau qui tombe dans le dos
    const fur = clothMat(0x6b6660);
    mesh(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), fur, J.head, 0, 0.04, -0.01).scale.set(1, 1.05, 1.12);
    const snout = mesh(new THREE.ConeGeometry(0.06, 0.16, 8), fur, J.head, 0, 0.11, 0.13); snout.rotation.x = Math.PI / 2 + 0.25; snout.scale.set(1, 1, 0.7);
    for (const sx of [-1, 1]) { mesh(new THREE.ConeGeometry(0.035, 0.09, 4), fur, J.head, sx * 0.07, 0.17, 0.0).rotation.z = -sx * 0.25; mesh(new THREE.SphereGeometry(0.012, 6, 4), gold, J.head, sx * 0.045, 0.14, 0.12); }
    for (let i = 0; i < 4; i++) { const c = mesh(new THREE.ConeGeometry(0.012, 0.05, 4), gold, J.head, (i - 1.5) * 0.03, 0.07, 0.17); c.rotation.x = Math.PI; }
    const pelt = mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.62, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9), fur, J.torso, 0, 0.25, -0.02); pelt.material = fur.clone(); pelt.material.side = THREE.DoubleSide;
    for (const k of ['L', 'R']) mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), fur, J['sh' + k], 0, 0.02, 0).scale.set(1.2, 0.8, 1.1);
  }
  // Ilias : une couronne de laurier d'or et des boucles sculptées
  if (st === 'ilias') {
  const crown = mesh(new THREE.TorusGeometry(0.105, 0.012, 6, 28, Math.PI * 1.6), gold, J.head, 0, 0.08, 0.0); crown.rotation.set(Math.PI / 2, 0, Math.PI * 0.7);
  for (let i = 0; i < 9; i++) { const a = Math.PI * 0.7 + (i / 8) * Math.PI * 1.6, l = mesh(new THREE.SphereGeometry(0.02, 6, 4), gold, J.head, Math.cos(a) * 0.105, 0.085, Math.sin(-a) * 0.105); l.scale.set(0.6, 0.35, 1.4); l.rotation.y = -a; }
  // des boucles de cheveux sculptées, derrière et sur le haut de la tête
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 * 1.0, row = i % 2, rr = 0.108 - row * 0.02, y = 0.07 + row * 0.05;
    if (Math.cos(a) > 0.55 && row === 0) continue;   // le front reste dégagé
    mesh(new THREE.SphereGeometry(0.028, 8, 6), mat, J.head, Math.sin(a) * rr, y, Math.cos(a) * rr * 1.02 - 0.005); }
  mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), mat, J.head, 0, 0.065, -0.01).scale.set(1, 0.9, 1.05);
  }
  // la cuirasse : un plastron de bronze bordé d'or, une ceinture à lambrequins ; des jambières et des sandales
  const armor = L.armor === 'bronze' ? bronzeMat() : goldMat({ rough: 0.32 });
  const cuir = mesh(lathe([[0.001, 0.02], [0.165, 0.03], [0.175, 0.14], [0.215, 0.3], [0.24, 0.42], [0.245, 0.5], [0.205, 0.555], [0.001, 0.57]], 28), armor, J.torso); cuir.scale.set(1.04, 1, 0.72);
  mesh(new THREE.TorusGeometry(0.165, 0.014, 6, 32), gold, J.torso, 0, 0.035, 0).scale.set(1, 1, 0.74);
  mesh(new THREE.TorusGeometry(0.205, 0.012, 6, 32), gold, J.torso, 0, 0.545, 0).scale.set(1, 1, 0.74);
  for (const sx of [-1, 1]) { const pec = mesh(new THREE.SphereGeometry(0.115, 16, 10), armor, J.torso, sx * 0.09, 0.42, 0.085); pec.scale.set(1, 0.6, 0.42); }
  for (let i = 0; i < 9; i++) { const a = (i / 9 - 0.5) * 2.6, t = mesh(new THREE.BoxGeometry(0.075, 0.14, 0.012), armor, J.hips, Math.sin(a) * 0.19, -0.06, Math.cos(a) * 0.15); t.rotation.set(0.12, a, 0); }
  for (const k of ['L', 'R']) {
    const g = mesh(lathe([[0.075, 0], [0.078, 0.1], [0.068, 0.26], [0.052, 0.34]], 16), armor, J['kn' + k], 0, -0.4, 0.008); g.scale.set(1, 1, 0.9);
    mesh(new THREE.TorusGeometry(0.05, 0.009, 5, 16), gold, J['kn' + k], 0, -0.4, 0.008).rotation.x = Math.PI / 2;
  }
  // épaulière de bronze
  mesh(new THREE.SphereGeometry(0.1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), bronze, J.shR, 0, 0.02, 0).scale.set(1.1, 0.8, 1);
  // le glaive dans la main droite (lame vers l'avant quand le bras est tendu)
  const wpn = joint(J.handR, 0, -0.02, 0.0);
  const grip = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.16, 8), bronze, wpn); grip.position.y = 0;
  mesh(new THREE.BoxGeometry(0.17, 0.03, 0.05), gold, wpn, 0, -0.09, 0);
  let blade;
  if (weapon === 'lance') {   // la lance de Délos : une longue hampe de bronze, une pointe d'or en feuille
    grip.visible = false;
    mesh(new THREE.CylinderGeometry(0.02, 0.022, 2.0, 8), bronze, wpn, 0, -0.45, 0);
    blade = mesh(bladeGeo(0.34, 0.07), gold, wpn, 0, -1.42, 0); blade.rotation.x = Math.PI;
    mesh(new THREE.TorusGeometry(0.03, 0.01, 5, 12), gold, wpn, 0, -1.4, 0).rotation.x = Math.PI / 2;
    F.tipLen = -1.78;
  } else if (weapon === 'marteau') {   // le marteau du Colosse : un manche, une lourde tête de marbre noir cerclée d'or
    mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.0, 8), bronze, wpn, 0, -0.42, 0);
    blade = mesh(new THREE.BoxGeometry(0.42, 0.22, 0.22), stoneMat('noir', { seed: 3 }), wpn, 0, -0.95, 0);
    for (const sx of [-1, 1]) mesh(new THREE.BoxGeometry(0.03, 0.25, 0.25), gold, wpn, sx * 0.16, -0.95, 0);
    F.tipLen = -1.0;
  } else if (weapon === 'dagues') {   // deux dagues fines et courbes, une dans chaque main
    blade = mesh(bladeGeo(0.42, 0.06), gold, wpn, 0, -0.1, 0); blade.rotation.x = Math.PI; F.tipLen = -0.55;
  } else if (weapon === 'arc') {   // l'arc d'Artémis est dans la main gauche ; la main droite tient une flèche
    grip.visible = false; blade = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 5), bronze, wpn, 0, -0.25, 0);
    mesh(new THREE.ConeGeometry(0.02, 0.07, 6), gold, wpn, 0, -0.62, 0).rotation.x = Math.PI; F.tipLen = -0.6;
  } else if (weapon === 'fouet') {   // le fouet d'Hécate : un manche d'or, une longue lanière tressée qui ondule
    grip.visible = true; const lash = joint(wpn, 0, -0.08, 0);
    for (let i = 0; i < 14; i++) { const a = i * 0.11, seg = mesh(new THREE.SphereGeometry(0.022 - i * 0.0011, 6, 5), clothMat(0x2a1a3a), lash, Math.sin(a * 1.6) * 0.06 * i * 0.2, -0.1 - i * 0.12, Math.sin(a) * 0.05); seg.scale.set(1, 2.2, 1); }
    blade = mesh(new THREE.OctahedronGeometry(0.035, 0), gold, lash, 0, -1.8, 0); F.lash = lash; F.tipLen = -1.8;
  } else if (weapon === 'labrys') {   // la labrys : une hache double, deux lames en croissant de part et d'autre d'un long manche
    grip.visible = false; mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.25, 8), bronze, wpn, 0, -0.5, 0);
    const ax = new THREE.CylinderGeometry(0.28, 0.28, 0.02, 28, 1, false, -0.9, 1.8);
    for (const sx of [-1, 1]) { const b = mesh(ax, gold, wpn, sx * 0.02, -1.0, 0); b.rotation.set(0, 0, Math.PI / 2); b.rotation.y = sx > 0 ? 0 : Math.PI; b.scale.set(1, 1, 0.8); }
    blade = mesh(new THREE.SphereGeometry(0.05, 10, 8), gold, wpn, 0, -1.0, 0); F.tipLen = -1.25;
  } else if (weapon === 'cestes') {   // les cestes : de lourds gantelets de bronze cerclés d'or (les deux poings)
    grip.visible = false; wpn.children[1].visible = false;
    for (const k of ['L', 'R']) { const fist = mesh(new THREE.SphereGeometry(0.085, 14, 10), bronze, J['hand' + k], 0, -0.02, 0); fist.scale.set(1, 1.15, 1.1);
      for (const y of [0.05, 0.1]) mesh(new THREE.TorusGeometry(0.06, 0.013, 5, 16), gold, J['hand' + k], 0, y, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) mesh(new THREE.ConeGeometry(0.014, 0.05, 5), gold, J['hand' + k], (i - 1.5) * 0.035, -0.07, 0.07).rotation.x = Math.PI * 0.6; }
    blade = mesh(new THREE.SphereGeometry(0.01, 4, 3), gold, wpn, 0, -0.05, 0); F.tipLen = -0.1;
  } else if (weapon === 'trident') {   // le trident : une hampe de bronze, trois dents d'or
    grip.visible = false; mesh(new THREE.CylinderGeometry(0.02, 0.022, 2.0, 8), bronze, wpn, 0, -0.45, 0);
    mesh(new THREE.BoxGeometry(0.26, 0.04, 0.04), gold, wpn, 0, -1.43, 0);
    for (const sx of [-1, 0, 1]) { const tooth = mesh(new THREE.ConeGeometry(0.03, sx ? 0.3 : 0.38, 6), gold, wpn, sx * 0.12, -1.6 - (sx ? 0 : 0.04), 0); tooth.rotation.x = Math.PI; }
    blade = mesh(new THREE.SphereGeometry(0.035, 8, 6), gold, wpn, 0, -1.43, 0); F.tipLen = -1.8;
  } else if (weapon === 'brandon') {   // le brandon d'Hestia : une torche de bronze, une flamme qui luit au bout
    grip.visible = false; mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.95, 8), bronze, wpn, 0, -0.4, 0);
    mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.16, 10), gold, wpn, 0, -0.9, 0);
    blade = mesh(new THREE.ConeGeometry(0.09, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff5a10, emissiveIntensity: 2.2 }), wpn, 0, -1.12, 0); blade.rotation.x = Math.PI; F.tipLen = -1.2;
  } else if (weapon === 'chakram') {   // les disques de braise : un anneau d'or à six pointes
    grip.visible = false; wpn.children[1].visible = false;
    blade = mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 28), gold, wpn, 0, -0.12, 0);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, c = mesh(new THREE.ConeGeometry(0.025, 0.08, 5), gold, wpn, Math.cos(a) * 0.19, -0.12 + Math.sin(a) * 0.19, 0); c.rotation.z = a - Math.PI / 2; }
    F.tipLen = -0.3;
  } else if (weapon === 'faucille') {   // la faucille de Cronos : un manche court, un grand croissant d'or
    mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.42, 8), bronze, wpn, 0, -0.2, 0);
    blade = mesh(new THREE.TorusGeometry(0.3, 0.028, 5, 26, Math.PI * 1.15), gold, wpn, 0.27, -0.45, 0); blade.rotation.z = Math.PI * 0.4; blade.scale.set(1, 1, 0.4); F.tipLen = -0.8;
  } else if (weapon === 'javelots') {   // les javelots d'Orion : une hampe fine, une pointe étoilée
    grip.visible = false; mesh(new THREE.CylinderGeometry(0.014, 0.016, 1.4, 6), bronze, wpn, 0, -0.35, 0);
    blade = mesh(bladeGeo(0.24, 0.05), gold, wpn, 0, -1.08, 0); blade.rotation.x = Math.PI;
    mesh(new THREE.OctahedronGeometry(0.04, 0), gold, wpn, 0, 0.32, 0); F.tipLen = -1.3;
  } else if (weapon === 'massue') {   // la massue du chasseur : du bois d'olivier noueux, cerclé de bronze
    grip.visible = false; const wood = clothMat(0x5a3a1e);
    blade = mesh(new THREE.CylinderGeometry(0.1, 0.035, 1.0, 9), wood, wpn, 0, -0.5, 0);
    for (const y of [-0.3, -0.62, -0.9]) mesh(new THREE.TorusGeometry(0.07 + (-y) * 0.03, 0.012, 5, 14), bronze, wpn, 0, y, 0).rotation.x = Math.PI / 2;
    for (let k = 0; k < 5; k++) mesh(new THREE.SphereGeometry(0.03, 6, 5), wood, wpn, Math.cos(k * 2.4) * 0.09, -0.55 - k * 0.08, Math.sin(k * 2.4) * 0.09);
    F.tipLen = -1.0;
  } else if (weapon === 'fronde') {   // la fronde des Pléiades : deux lanières et une poche, une étoile de plomb dedans
    grip.visible = false; wpn.children[1].visible = false;
    for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.42, 4), clothMat(0x6a4a2a), wpn, sx * 0.04, -0.2, 0).rotation.z = sx * 0.12;
    mesh(new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), clothMat(0x6a4a2a), wpn, 0, -0.42, 0);
    blade = mesh(new THREE.OctahedronGeometry(0.04, 0), new THREE.MeshStandardMaterial({ color: 0xdfe8ff, emissive: 0x9ab8ff, emissiveIntensity: 1.6 }), wpn, 0, -0.44, 0); F.tipLen = -0.45;
  } else if (weapon === 'voilee') {   // la lame voilée : une épée longue et fine, d'un argent pâle
    blade = mesh(bladeGeo(0.95, 0.035), new THREE.MeshStandardMaterial({ color: 0xdfeef8, metalness: 0.9, roughness: 0.2, emissive: 0x3a6a8a, emissiveIntensity: 0.4 }), wpn, 0, -0.1, 0); blade.rotation.x = Math.PI;
    mesh(new THREE.TorusGeometry(0.06, 0.008, 5, 16), gold, wpn, 0, -0.06, 0); F.tipLen = -1.05;
  } else if (weapon === 'lyre') {   // la lyre d'Orphée : deux cornes d'or, une barre, sept cordes
    grip.visible = false; wpn.children[1].visible = false;
    for (const sx of [-1, 1]) { const h = mesh(new THREE.TorusGeometry(0.12, 0.016, 5, 14, Math.PI * 0.8), gold, wpn, sx * 0.1, -0.22, 0); h.rotation.z = sx > 0 ? -0.3 : Math.PI + 0.3; }
    mesh(new THREE.BoxGeometry(0.28, 0.025, 0.025), gold, wpn, 0, -0.36, 0);
    mesh(new THREE.BoxGeometry(0.16, 0.05, 0.04), bronze, wpn, 0, -0.05, 0);
    for (let k = 0; k < 7; k++) mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.3, 3), clothMat(0xf4ecd8), wpn, (k - 3) * 0.022, -0.2, 0);
    blade = mesh(new THREE.SphereGeometry(0.02, 6, 4), gold, wpn, 0, -0.38, 0); F.tipLen = -0.4;
  } else if (weapon === 'asphodele') {   // la faux d'Asphodèle : une longue hampe noire, une lame pâle en croissant
    grip.visible = false; mesh(new THREE.CylinderGeometry(0.02, 0.022, 1.8, 8), stoneMat('noir', { seed: 7 }), wpn, 0, -0.55, 0);
    blade = mesh(new THREE.TorusGeometry(0.42, 0.03, 5, 28, Math.PI * 0.75), new THREE.MeshStandardMaterial({ color: 0xe8f0f4, metalness: 0.7, roughness: 0.3, emissive: 0x4a7a9a, emissiveIntensity: 0.5 }), wpn, 0.4, -1.42, 0);
    blade.rotation.z = Math.PI * 0.55; blade.scale.set(1, 1, 0.35); F.tipLen = -1.6;
  } else if (NEW2[weapon]) {
    grip.visible = false; wpn.children[1].visible = false; const r = buildNew2(weapon, wpn, gold, bronze); blade = r.b; F.tipLen = r.tip;
  } else {
    blade = mesh(bladeGeo(), gold, wpn, 0, -0.1, 0); blade.rotation.x = Math.PI;
    F.tipLen = -0.88;
  }
  mesh(new THREE.SphereGeometry(0.025, 8, 6), gold, wpn, 0, 0.09, 0);
  // la lame prolonge l'avant-bras : bras tendu, elle part devant
  F.blade = blade; F.wpn = wpn;
  // au bras gauche : le bouclier rond d'Ilias, la seconde dague ou l'arc de Néréa, le grand bouclier-tour de Thoros
  const sh = joint(J.elL, 0.07, -0.15, 0.02);
  if (NEW_WPN.includes(weapon) || NEW2[weapon] === 'none') { sh.visible = false; F.shieldArm = sh; }
  else if (NEW2[weapon] === 'dual') { const w2 = joint(J.handL, 0, -0.02, 0); buildNew2(weapon, w2, gold, bronze); w2.scale.x = -1; sh.visible = false; F.shieldArm = w2; }
  else if (weapon === 'arc') {
    const bow = joint(J.handL, 0, -0.02, 0); sh.visible = false;
    // bras tendu, le -y de la main regarde devant et son z monte : l'arc est debout, le ventre devant, la corde vers Néréa
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0.13, -0.52), new THREE.Vector3(0, -0.13, 0), new THREE.Vector3(0, 0.13, 0.52));
    mesh(new THREE.TubeGeometry(curve, 24, 0.017, 6), gold, bow);
    for (const z of [-0.52, 0.52]) mesh(new THREE.SphereGeometry(0.025, 8, 6), gold, bow, 0, 0.13, z);
    mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.04, 3), clothMat(0xf4ecd8), bow, 0, 0.13, 0).rotation.x = Math.PI / 2;
    F.bow = bow; F.shieldArm = bow;
  } else if (wh === 'nerea') {
    const w2 = joint(J.handL, 0, -0.02, 0); mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 8), bronze, w2);
    if (weapon === 'dagues') { const b2 = mesh(bladeGeo(0.42, 0.06), gold, w2, 0, -0.1, 0); b2.rotation.x = Math.PI; } else mesh(bladeGeo(0.28, 0.05), gold, w2, 0, -0.1, 0).rotation.x = Math.PI;
    sh.visible = false; F.shieldArm = w2;
  } else if (wh === 'thoros' && weapon !== 'cestes') {   // le bouclier-tour : un grand rectangle bombé de bronze, une bande d'or
    const tg = new THREE.CylinderGeometry(0.55, 0.55, 0.72, 20, 1, true, -0.42, 0.84); tg.translate(0, 0, -0.55);
    const tm = bronzeMat(); tm.side = THREE.DoubleSide; mesh(tg, tm, sh).rotation.set(0, Math.PI / 2, 0);
    mesh(new THREE.BoxGeometry(0.05, 0.74, 0.02), gold, sh, 0.0, 0, 0.0);
    mesh(new THREE.SphereGeometry(0.06, 12, 8), gold, sh, 0.02, 0, 0).scale.set(0.5, 1, 1);
    F.shieldArm = sh;
  } else if (weapon === 'cestes') { sh.visible = false; F.shieldArm = J.handL.children[J.handL.children.length - 1] || sh; }
  else {
    sh.rotation.set(0, 0, Math.PI / 2);
    const disc = mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 40), bronze, sh); disc.rotation.x = Math.PI / 2;
    const boss = mesh(new THREE.SphereGeometry(0.07, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), gold, sh, 0, 0, 0.012); boss.rotation.x = Math.PI / 2;
    const rim = mesh(new THREE.TorusGeometry(0.27, 0.014, 6, 48), gold, sh); rim.rotation.x = 0;
    sh.rotation.set(0, Math.PI / 2, 0);
    F.shieldArm = sh;
  }
  // l'écharpe rouge : un ruban qui flotte, mis à jour par la physique simple de updateScarf
  const N = 10, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 2 * 3), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
  const scarf = new THREE.Mesh(geo, clothMat((HERO_LOOK[who] || HERO_LOOK.ilias).scarf)); scarf.castShadow = true; scarf.frustumCulled = false;
  F.scarf = { mesh: scarf, pts: Array.from({ length: N }, () => new THREE.Vector3()), old: Array.from({ length: N }, () => new THREE.Vector3()), init: false };
  F.mat = mat; F.kind = 'hero';
  return F;
}

// le ruban suit un point d'attache (le cou), tiré par la gravité et le vent, retenu par des longueurs fixes
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _side = new THREE.Vector3();
export function updateScarf(F, dt, wind) {
  const S = F.scarf, P = S.pts, O = S.old, seg = 0.1;
  F.J.torso.updateWorldMatrix(true, false);
  _a.set(0, 0.6, -0.08).applyMatrix4(F.J.torso.matrixWorld);
  if (!S.init) { for (let i = 0; i < P.length; i++) { P[i].copy(_a); P[i].y -= i * seg * 0.3; P[i].z -= i * seg; O[i].copy(P[i]); } S.init = true; }
  P[0].copy(_a); O[0].copy(_a);
  const g = -9 * dt * dt;
  for (let i = 1; i < P.length; i++) {
    const p = P[i], o = O[i], vx = (p.x - o.x) * 0.96, vy = (p.y - o.y) * 0.96, vz = (p.z - o.z) * 0.96;
    o.copy(p); p.x += vx + wind.x * dt * dt * (0.6 + i * 0.1); p.y += vy + g; p.z += vz + wind.z * dt * dt * (0.6 + i * 0.1);
    if (p.y < 0.03) p.y = 0.03;
  }
  for (let k = 0; k < 3; k++) for (let i = 1; i < P.length; i++) {
    _b.subVectors(P[i], P[i - 1]); const d = _b.length() || 1e-6, diff = (d - seg) / d;
    if (i === 1) P[i].addScaledVector(_b, -diff); else { P[i].addScaledVector(_b, -diff * 0.5); P[i - 1].addScaledVector(_b, diff * 0.5); }
  }
  const pos = S.mesh.geometry.attributes.position;
  for (let i = 0; i < P.length; i++) {
    const w = 0.085 * (1 - i / P.length * 0.55);
    _side.set(1, 0, 0).applyQuaternion(F.root.quaternion);
    pos.setXYZ(i * 2, P[i].x - _side.x * w, P[i].y - _side.y * w, P[i].z - _side.z * w);
    pos.setXYZ(i * 2 + 1, P[i].x + _side.x * w, P[i].y + _side.y * w, P[i].z + _side.z * w);
  }
  pos.needsUpdate = true; S.mesh.geometry.computeVertexNormals(); S.mesh.geometry.computeBoundingSphere();
}

// ---- les ennemis
// une aile d'or : des plumes extrudées en éventail (la Gardienne)
function wingGeo() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.05, 0.25, 0.04, 0.55, 0, 0.7); s.bezierCurveTo(-0.04, 0.55, -0.05, 0.25, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 8 }); return g;
}
// une lame courbe (la Furie) : un croissant extrudé
function sickleGeo() {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.2, 0.25, 0.05, 0.55); s.quadraticCurveTo(0.12, 0.25, -0.03, 0.02); s.lineTo(0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 1, curveSegments: 12 }); g.rotateX(Math.PI); return g;
}
// un ennemi. elite : 'blinde' | 'vif' | null — ses veines deviennent d'or et luisent
// les ornements des créatures « parentes » : cornes, crête, auréole, couronne, piques, ailes, œil
function adorn(F, acc, vein) {
  const J = F.J, gold = goldMat({ rough: 0.25 }), glow = new THREE.MeshStandardMaterial({ color: vein, emissive: vein, emissiveIntensity: 2.2 });
  for (const a of acc) {
    if (a === 'cornes') for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.035, 0.24, 8), gold, J.head, s * 0.08, 0.1, 0); h.rotation.set(-0.4, 0, -s * 0.5); }
    else if (a === 'crete') mesh(new THREE.BoxGeometry(0.025, 0.1, 0.26), glow, J.head, 0, 0.15, -0.02);
    else if (a === 'halo') mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 32), glow, J.head, 0, 0.2, -0.05).rotation.x = Math.PI / 2;
    else if (a === 'couronne') for (let i = 0; i < 7; i++) { const t = i / 7 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.018, 0.09, 5), gold, J.head, Math.sin(t) * 0.1, 0.13, Math.cos(t) * 0.1); }
    else if (a === 'piques') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const p = mesh(new THREE.ConeGeometry(0.025, 0.14, 6), gold, J.torso, s * (0.14 + i * 0.03), 0.42 - i * 0.04, -0.02); p.rotation.z = -s * (0.6 + i * 0.2); }
    else if (a === 'ailes') { F.wings = F.wings || []; for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.08, 0.4, -0.12); F.wings.push(wj); for (let i = 0; i < 5; i++) { const w = mesh(wingGeo(), gold, wj); w.scale.setScalar(0.7 - i * 0.07); w.rotation.set(0.25, sx * 0.3, -sx * (0.4 + i * 0.22)); } } }
    else if (a === 'oeil') { const e = mesh(new THREE.SphereGeometry(0.045, 10, 8), glow, J.head, 0, 0.03, 0.1); e.scale.z = 0.5; }
  }
}
export function makeFoe(type, seed, elite, aff) {
  const T = FOES[type], F = buildFoe(T?.look || type, seed);
  if (T?.look) {   // une créature parente : le corps d'une autre, sa propre pierre, ses veines, sa taille, ses ornements
    if (T.mat !== FOES[T.look].mat) { const old = F.mat, m = stoneMat(T.mat, { seed: seed + 61 }); F.root.traverse(o => { if (o.material === old) o.material = m; }); F.mat = m; }
    const u = F.mat.userData.u; u.uVein.value.setHex(T.vein); u.uGold.value = Math.max(u.uGold.value, 0.5); u.uVeinW.value = Math.max(u.uVeinW.value, 0.09);
    F.body.scale.multiplyScalar(T.scale); adorn(F, T.acc, T.vein);
  }
  if (aff) {   // une variante : ses veines prennent sa couleur et luisent ; le géant grandit, la copie du jumeau rapetisse, le spectral devient translucide
    const A = AFFIXES[aff === 'mini' ? 'double' : aff], u = F.mat.userData.u;
    u.uVein.value.setHex(A.vein); u.uGold.value = 0.8; u.uVeinW.value = 0.13;
    if (aff === 'geant') F.body.scale.multiplyScalar(A.scale); else if (aff === 'mini') F.body.scale.multiplyScalar(0.7);
    if (aff === 'ombre') { F.mat.transparent = true; F.mat.opacity = 0.55; F.mat.depthWrite = false; }
    F.aff = aff; F.affCol = new THREE.Color(A.vein);
  }
  if (elite) { const u = F.mat.userData.u; u.uVein.value.set(0xe0a93e); u.uGold.value = 0.9; u.uVeinW.value = 0.12; F.elite = elite;
    if (elite === 'blinde') { const p = mesh(new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), goldMat(), F.J.shL, 0, 0.02, 0); p.scale.set(1.1, 0.8, 1); mesh(p.geometry, p.material, F.J.shR, 0, 0.02, 0).scale.set(1.1, 0.8, 1); }
    if (elite === 'vif') for (const k of ['L', 'R']) mesh(new THREE.TorusGeometry(0.05, 0.01, 5, 16), goldMat(), F.J['kn' + k], 0, -0.2, 0).rotation.x = Math.PI / 2; }
  return F;
}
function buildFoe(type, seed) {
  if (FOES[type]?.gen) return buildGen(FOES[type].gen, seed);
  const gold = goldMat({ rough: 0.25 });
  if (type === 'colosse') {
    const mat = stoneMat('noir', { seed });
    const F = rig(1.75, mat, { broad: 1.25 }), J = F.J;
    mesh(skirtGeo(0.2, 0.3, 0.32), mat, J.hips, 0, -0.16, 0).scale.set(1.1, 1, 0.85);
    mesh(new THREE.TorusGeometry(0.17, 0.02, 6, 32), gold, J.hips, 0, 0.03, 0).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.03, 0.14, 8), gold, J.head, s * 0.075, 0.14, 0); h.rotation.z = -s * 0.5; }
    // un collier d'or, des bracelets
    mesh(new THREE.TorusGeometry(0.11, 0.022, 6, 24), gold, J.torso, 0, 0.6, 0).rotation.x = Math.PI / 2;
    for (const k of ['L', 'R']) mesh(new THREE.TorusGeometry(0.048, 0.014, 6, 18), gold, J['el' + k], 0, -0.2, 0).rotation.x = Math.PI / 2;
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8), mat, wpn, 0, 0.05, 0);
    const head = mesh(lathe([[0.001, -0.62], [0.09, -0.6], [0.13, -0.45], [0.12, -0.2], [0.07, -0.1], [0.001, -0.09]], 14), stoneMat('pierre', { seed: seed + 3 }), wpn);
    for (const y of [-0.22, -0.45]) mesh(new THREE.TorusGeometry(0.125, 0.012, 6, 24), gold, wpn, 0, y, 0).rotation.x = Math.PI / 2;
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: head, tipLen: -0.6 }); return F;
  }
  if (type === 'lanceur') {
    const mat = stoneMat('bronze', { seed });
    const F = rig(0.97, mat), J = F.J;
    mesh(skirtGeo(0.15, 0.22, 0.3), mat, J.hips, 0, -0.15, 0).scale.set(1, 1, 0.8);
    mesh(new THREE.ConeGeometry(0.13, 0.26, 18, 1, true), mat, J.head, 0, 0.1, -0.02).rotation.x = -0.25;
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 6), bronzeMat(), wpn, 0, -0.2, 0);
    const tip = mesh(new THREE.ConeGeometry(0.035, 0.2, 8), gold, wpn, 0, -1.03, 0); tip.rotation.x = Math.PI;
    const q = mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.4, 10), bronzeMat(), J.torso, 0.08, 0.35, -0.16); q.rotation.z = 0.4;
    for (let i = 0; i < 3; i++) { const j = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.5, 5), bronzeMat(), J.torso, 0.06 + i * 0.03, 0.5, -0.16); j.rotation.z = 0.4; }
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: -1.2 }); return F;
  }
  if (type === 'furie') {   // une coureuse de bronze, fine, cheveux en flamme, deux lames courbes
    const mat = stoneMat('bronze', { seed: seed + 11 });
    const F = rig(0.92, mat, { broad: 0.85 }), J = F.J;
    mesh(skirtGeo(0.14, 0.2, 0.22), mat, J.hips, 0, -0.1, 0).scale.set(1, 1, 0.8);
    for (let i = 0; i < 5; i++) { const c = mesh(new THREE.ConeGeometry(0.05, 0.32, 8), gold, J.head, (i - 2) * 0.035, 0.1, -0.06 - Math.abs(i - 2) * 0.01); c.rotation.x = -1.05 - (i % 2) * 0.15; }
    const blades = [];
    for (const k of ['L', 'R']) { const w = joint(J['hand' + k], 0, -0.02, 0); blades.push(mesh(sickleGeo(), gold, w, 0, -0.02, 0)); }
    const wpn = J.handR.children[J.handR.children.length - 1];
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: blades[1], tipLen: -0.5 }); return F;
  }
  if (type === 'gardien') {   // un hoplite lourd : grand bouclier rectangulaire bombé, épée courte, casque fermé
    const mat = stoneMat('marbre', { seed: seed + 5 });
    const F = rig(1.12, mat, { broad: 1.1 }), J = F.J;
    mesh(skirtGeo(0.17, 0.26, 0.34), mat, J.hips, 0, -0.17, 0).scale.set(1, 1, 0.8);
    mesh(new THREE.SphereGeometry(0.135, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), bronzeMat(), J.head, 0, 0.03, 0).scale.set(0.95, 1.15, 1.05);
    const crest = mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 20, Math.PI), gold, J.head, 0, 0.07, 0); crest.scale.set(1.15, 1.25, 1.6);
    const shl = joint(J.torso, 0.1, 0.22, 0.36); shl.scale.setScalar(0.85);
    const sg = new THREE.CylinderGeometry(0.6, 0.6, 0.95, 28, 1, true, -0.52, 1.04); sg.translate(0, 0, -0.6);
    const sm = bronzeMat(); sm.side = THREE.DoubleSide; sm.color.setHex(0xb07a3c);
    mesh(sg, sm, shl);
    for (const y of [-0.475, 0.475]) { const r = mesh(new THREE.TorusGeometry(0.6, 0.014, 5, 40, 1.04), gold, shl, 0, y, -0.6); r.rotation.set(Math.PI / 2, 0, Math.PI / 2 - 0.52); }
    for (const x of [-0.297, 0.297]) mesh(new THREE.BoxGeometry(0.028, 0.95, 0.028), gold, shl, x, 0, -0.6 + Math.sqrt(0.36 - x * x));
    mesh(new THREE.SphereGeometry(0.08, 14, 10), gold, shl, 0, 0.05, 0.02).scale.set(1, 1, 0.6);
    mesh(new THREE.ConeGeometry(0.03, 0.1, 4), gold, shl, 0, 0.05, 0.07).rotation.x = Math.PI / 2;
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 8), bronzeMat(), wpn);
    mesh(new THREE.BoxGeometry(0.14, 0.025, 0.04), gold, wpn, 0, -0.07, 0);
    const blade = mesh(bladeGeo(0.5, 0.07), gold, wpn, 0, -0.08, 0); blade.rotation.x = Math.PI;
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: blade, tipLen: -0.6, shieldBig: shl }); return F;
  }
  if (type === 'oracle') {   // une prêtresse de marbre noir, longue robe, auréole d'or derrière la tête, un bâton
    const mat = stoneMat('noir', { seed: seed + 7 });
    const F = rig(1.0, mat, { broad: 0.9 }), J = F.J;
    mesh(skirtGeo(0.17, 0.36, 0.95), mat, J.hips, 0, -0.43, 0).scale.set(1, 1, 0.85);
    mesh(new THREE.SphereGeometry(0.14, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), mat, J.head, 0, 0.02, -0.01).scale.set(1, 1.15, 1.1);
    const halo = mesh(new THREE.TorusGeometry(0.2, 0.012, 6, 40), gold, J.head, 0, 0.08, -0.14);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = mesh(new THREE.ConeGeometry(0.012, 0.08, 4), gold, J.head, Math.cos(a) * 0.25, 0.08 + Math.sin(a) * 0.25, -0.14); r.rotation.z = a - Math.PI / 2; }
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.6, 6), bronzeMat(), wpn, 0, -0.3, 0);
    const orb = mesh(new THREE.IcosahedronGeometry(0.07, 1), gold, wpn, 0, 0.52, 0);
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: orb, tipLen: 0.52, halo }); return F;
  }
  if (type === 'gardienne') {   // la Gardienne du Seuil : une géante de marbre blanc, casque ailé d'or, grandes ailes, une hallebarde
    const mat = stoneMat('marbre', { seed: seed + 21 });
    const F = rig(2.5, mat, { broad: 1.05 }), J = F.J, bronze = bronzeMat();
    mesh(skirtGeo(0.17, 0.34, 0.6), mat, J.hips, 0, -0.28, 0).scale.set(1, 1, 0.85);
    const cuir = mesh(lathe([[0.001, 0.02], [0.165, 0.03], [0.175, 0.14], [0.215, 0.3], [0.24, 0.42], [0.245, 0.5], [0.205, 0.555], [0.001, 0.57]], 28), gold, J.torso); cuir.scale.set(1.04, 1, 0.72);
    mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, J.head, 0, 0.03, 0).scale.set(0.95, 1.12, 1.05);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { const w = mesh(wingGeo(), gold, J.head, sx * 0.12, 0.06 + i * 0.025, -0.02); w.scale.setScalar(0.22 - i * 0.04); w.rotation.set(-0.3, sx * 1.4, -sx * (0.9 + i * 0.25)); }
    const wings = [];
    for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.1, 0.48, -0.12); wings.push(wj);
      for (let i = 0; i < 7; i++) { const w = mesh(wingGeo(), gold, wj); w.scale.setScalar(0.9 - i * 0.07); w.rotation.set(0.25, sx * 0.3, -sx * (0.45 + i * 0.22)); w.position.set(sx * i * 0.02, -i * 0.02, -i * 0.01); } }
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 8), bronze, wpn, 0, -0.25, 0);
    const blade = mesh(bladeGeo(0.5, 0.11), gold, wpn, 0, -0.98, 0); blade.rotation.x = Math.PI;
    const ax = mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.015, 24, 1, false, 0, Math.PI), gold, wpn, 0, -0.95, 0); ax.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: blade, tipLen: -1.45, wings }); return F;
  }
  if (type === 'spectre') {   // une ombre d'obsidienne : longue robe, capuche, deux yeux d'or, deux faucilles
    const mat = stoneMat('noir', { seed: seed + 13 });
    const F = rig(1.02, mat, { broad: 0.85 }), J = F.J;
    mesh(skirtGeo(0.16, 0.4, 0.98), mat, J.hips, 0, -0.45, 0).scale.set(1, 1, 0.8);
    const hood = mesh(new THREE.SphereGeometry(0.16, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat, J.head, 0, 0.03, -0.03); hood.scale.set(1.08, 1.3, 1.2);   // la capuche, qui couvre la tête
    const tip = mesh(new THREE.ConeGeometry(0.07, 0.16, 12), mat, J.head, 0, 0.2, -0.1); tip.rotation.x = -0.7;
    const eye = new THREE.MeshStandardMaterial({ color: 0xffc060, emissive: 0xffa030, emissiveIntensity: 3 });
    for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.018, 8, 6), eye, J.head, sx * 0.045, 0.02, 0.11);
    const blades = [];
    for (const k of ['L', 'R']) { const w = joint(J['hand' + k], 0, -0.02, 0); blades.push(mesh(sickleGeo(), gold, w, 0, -0.02, 0)); }
    const wpn = J.handR.children[J.handR.children.length - 1];
    Object.assign(F, { glow: [gold, eye], wpn, mat, kind: type, tip: blades[1], tipLen: -0.5 }); return F;
  }
  if (type === 'porteur') {   // un porteur de bronze : bonnet, une amphore de feu grégeois tenue à l'épaule
    const mat = stoneMat('bronze', { seed: seed + 17 });
    const F = rig(1.0, mat, { broad: 1.05 }), J = F.J;
    mesh(skirtGeo(0.16, 0.24, 0.32), mat, J.hips, 0, -0.16, 0).scale.set(1, 1, 0.8);
    mesh(new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), bronzeMat(), J.head, 0, 0.05, 0).scale.set(1, 1.3, 1);
    const wpn = joint(J.handR, 0, -0.02, 0);
    const fire = new THREE.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff5a10, emissiveIntensity: 1.5 });
    const amph = mesh(lathe([[0.001, -0.38], [0.06, -0.37], [0.13, -0.26], [0.14, -0.14], [0.08, -0.04], [0.05, 0.0], [0.001, 0.0]], 18), stoneMat('pierre', { seed }), wpn);
    mesh(new THREE.SphereGeometry(0.04, 10, 8), fire, wpn, 0, 0.0, 0);
    for (let i = 0; i < 2; i++) { const a = mesh(lathe([[0.001, -0.25], [0.05, -0.24], [0.09, -0.17], [0.06, -0.05], [0.001, 0]], 12), stoneMat('pierre', { seed: seed + i }), J.torso, -0.12 + i * 0.1, 0.38, -0.2); a.rotation.x = Math.PI; }
    Object.assign(F, { glow: [gold, fire], wpn, mat, kind: type, tip: amph, tipLen: -0.3 }); return F;
  }
  if (type === 'archer') {   // une archère de bronze : arc d'or à la main gauche, carquois dans le dos
    const mat = stoneMat('bronze', { seed: seed + 19 });
    const F = rig(0.96, mat, { broad: 0.88 }), J = F.J;
    mesh(skirtGeo(0.14, 0.22, 0.42), mat, J.hips, 0, -0.2, 0).scale.set(1, 1, 0.8);
    for (let i = 0; i < 3; i++) { const c = mesh(new THREE.SphereGeometry(0.05, 10, 8), mat, J.head, 0, 0.02 - i * 0.07, -0.12 - i * 0.02); c.scale.set(1, 1.2, 1); }
    mesh(new THREE.TorusGeometry(0.12, 0.012, 5, 24), gold, J.head, 0, 0.06, 0).rotation.x = Math.PI / 2;
    const bow = joint(J.handL, 0, -0.02, 0);
    const arc = mesh(new THREE.TorusGeometry(0.45, 0.014, 6, 24, Math.PI * 0.8), gold, bow, 0.12, 0, 0); arc.rotation.set(0, Math.PI / 2, Math.PI * 0.6);
    const q = mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 10), bronzeMat(), J.torso, 0.08, 0.35, -0.16); q.rotation.z = 0.35;
    const wpn = joint(J.handR, 0, -0.02, 0);
    const tip = mesh(new THREE.ConeGeometry(0.02, 0.1, 6), gold, wpn, 0, -0.2, 0); tip.rotation.x = Math.PI;
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: -0.25 }); return F;
  }
  if (type === 'taureau') {   // le Taureau d'airain : un géant à tête de taureau, larges cornes d'or, poings cerclés
    const mat = stoneMat('noir', { seed: seed + 23 });
    const F = rig(1.6, mat, { broad: 1.35 }), J = F.J;
    mesh(skirtGeo(0.2, 0.3, 0.3), mat, J.hips, 0, -0.15, 0).scale.set(1.1, 1, 0.85);
    mesh(new THREE.SphereGeometry(0.15, 18, 12), mat, J.head, 0, 0.02, -0.01).scale.set(1.05, 0.95, 1.1);   // le crâne large
    const snout = mesh(new THREE.SphereGeometry(0.09, 16, 10), mat, J.head, 0, -0.05, 0.11); snout.scale.set(1, 0.85, 1.3);
    for (const sx of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.05, 10, 6), mat, J.head, sx * 0.15, 0.03, -0.02); e.scale.set(1.4, 0.5, 0.8); }
    mesh(new THREE.TorusGeometry(0.035, 0.009, 5, 14), gold, J.head, 0, -0.12, 0.2);
    for (const sx of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.035, 0.32, 10), gold, J.head, sx * 0.16, 0.1, 0.02); h.rotation.set(0.5, 0, -sx * 1.15); }
    for (const k of ['L', 'R']) mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 18), gold, J['el' + k], 0, -0.22, 0).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.12, 0.024, 6, 24), gold, J.torso, 0, 0.6, 0).rotation.x = Math.PI / 2;
    const wpn = joint(J.handR, 0, -0.02, 0);
    const fist = mesh(new THREE.SphereGeometry(0.07, 10, 8), mat, wpn, 0, -0.04, 0);
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: fist, tipLen: -0.1 }); return F;
  }
  const REUSE = { chimere: ['lynx', 3.3, 0xff6a20], asterion: ['minotaure', 1.4, 0xb070ff], sibylle: ['pretresse', 2.3, 0x5a7ae0], talos: ['golem', 1.35, 0xff8a2a] };
  if (REUSE[type]) {   // quatre gardiens reprennent une créature, en bien plus grand et d'une autre pierre ; chacun reçoit sa marque
    const [base, k, vein] = REUSE[type], F = buildFoe(base, seed), u = F.mat.userData.u; F.body.scale.multiplyScalar(k);
    u.uVein.value.setHex(vein); u.uGold.value = 0.75; u.uVeinW.value = 0.12;
    if (type === 'chimere') {   // deux cornes de chèvre et une queue de serpent dressée
      for (const s of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.05, 0.34, 8), gold, F.J.head, s * 0.08, 0.12, -0.02); h.rotation.set(-0.7, 0, -s * 0.35); }
      const tail = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0, 0.15, -0.25], [0, 0.45, -0.3], [0, 0.6, -0.12]].map(p => new THREE.Vector3(...p))), 20, 0.03, 6), F.mat, F.J.hips, 0, 0.05, -0.2);
      mesh(new THREE.SphereGeometry(0.06, 10, 8), gold, tail, 0, 0.6, -0.1);
    } else if (type === 'asterion') { mesh(new THREE.TorusGeometry(0.15, 0.022, 6, 28), gold, F.J.head, 0, 0.16, 0).rotation.x = Math.PI / 2; }   // une couronne entre les cornes
    else if (type === 'sibylle') { F.halo = joint(F.J.head, 0, 0.12, -0.2); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; mesh(new THREE.BoxGeometry(0.05, 0.07, 0.01), gold, F.halo, Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0).rotation.z = a; } }   // une couronne de pages d'or
    else { const e = mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff8a2a, emissive: 0xff6a10, emissiveIntensity: 3 }), F.J.head, 0, 0.04, 0.11); e.scale.z = 0.4; }   // l'œil-four de Talos
    F.kind = type; return F;
  }
  if (['veilleur', 'reine', 'archonte', 'heraut', 'triton', 'thanatos', 'cronos'].includes(type)) {   // les gardiens des étages, sur le modèle de la Gardienne
    const mat = stoneMat({ veilleur: 'noir', reine: 'bronze', triton: 'bronze', thanatos: 'noir', cronos: 'noir' }[type] || 'marbre', { seed: seed + 29 });
    const VEIN = { archonte: 0xe0a93e, triton: 0x3fb8c0, thanatos: 0x8a5aff, cronos: 0xe0a93e };
    if (VEIN[type]) { const u = mat.userData.u; u.uVein.value.set(VEIN[type]); u.uGold.value = 0.8; u.uVeinW.value = 0.1; }
    const F = rig(type === 'archonte' ? 2.65 : 2.5, mat, { broad: type === 'reine' ? 0.95 : 1.05 }), J = F.J, bronze = bronzeMat();
    mesh(skirtGeo(0.17, 0.36, 0.7), mat, J.hips, 0, -0.32, 0).scale.set(1, 1, 0.85);
    const cuir = mesh(lathe([[0.001, 0.02], [0.165, 0.03], [0.175, 0.14], [0.215, 0.3], [0.24, 0.42], [0.245, 0.5], [0.205, 0.555], [0.001, 0.57]], 28), gold, J.torso); cuir.scale.set(1.04, 1, 0.72);
    let halo = null; const wings = [];
    if (type === 'veilleur') {   // une couronne d'orbes qui tourne derrière lui, un capuchon
      halo = joint(J.head, 0, 0.1, -0.18);
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; mesh(new THREE.IcosahedronGeometry(0.035, 1), gold, halo, Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0); }
      mesh(new THREE.TorusGeometry(0.3, 0.008, 5, 48), gold, halo);
      mesh(new THREE.ConeGeometry(0.17, 0.36, 18, 1, true), mat, J.head, 0, 0.08, -0.03).rotation.x = -0.35;
    } else if (type === 'reine') {   // une couronne à pointes, un grand bouclier rond
      for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.02, 0.12, 6), gold, J.head, Math.sin(a) * 0.12, 0.13, Math.cos(a) * 0.12); }
      mesh(new THREE.TorusGeometry(0.125, 0.015, 6, 28), gold, J.head, 0, 0.08, 0).rotation.x = Math.PI / 2;
      const shl = joint(J.elL, 0.07, -0.15, 0.02); const d = mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 32), bronze, shl); d.rotation.z = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.3, 0.014, 6, 40), gold, shl).rotation.y = Math.PI / 2;
    } else if (type === 'heraut') {   // le Héraut : casque à crête rouge, bouclier rond
      mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), bronze, J.head, 0, 0.03, 0).scale.set(0.95, 1.12, 1.05);
      mesh(new THREE.BoxGeometry(0.03, 0.12, 0.32), new THREE.MeshStandardMaterial({ color: 0xb02a20, roughness: 0.8 }), J.head, 0, 0.17, -0.02);
      const shl = joint(J.elL, 0.07, -0.15, 0.02); mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 32), bronze, shl).rotation.z = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.32, 0.016, 6, 40), gold, shl).rotation.y = Math.PI / 2;
    } else if (type === 'triton') {   // le Triton : couronne de corail, nageoires sur les bras
      for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const c = mesh(new THREE.ConeGeometry(0.025, 0.16, 6), gold, J.head, Math.sin(a) * 0.11, 0.14, Math.cos(a) * 0.11); c.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); }
      for (const el of [J.elL, J.elR]) { const f = mesh(wingGeo(), gold, el, 0, -0.1, -0.06); f.scale.setScalar(0.45); f.rotation.set(0, Math.PI / 2, Math.PI); }
    } else if (type === 'thanatos') {   // Thanatos : capuchon, grandes ailes noires
      mesh(new THREE.ConeGeometry(0.18, 0.4, 18, 1, true), mat, J.head, 0, 0.08, -0.03).rotation.x = -0.35;
      for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.1, 0.48, -0.12); wings.push(wj);
        for (let i = 0; i < 8; i++) { const w = mesh(wingGeo(), mat, wj); w.scale.setScalar(1.1 - i * 0.07); w.rotation.set(0.25, sx * 0.3, -sx * (0.4 + i * 0.2)); w.position.set(sx * i * 0.02, -i * 0.02, -i * 0.01); } }
    } else if (type === 'cronos') {   // Cronos : une horloge d'or derrière lui, douze heures
      halo = joint(J.head, 0, 0.05, -0.22);
      mesh(new THREE.TorusGeometry(0.42, 0.018, 6, 48), gold, halo);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; mesh(new THREE.BoxGeometry(0.02, i % 3 ? 0.06 : 0.12, 0.02), gold, halo, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0).rotation.z = a - Math.PI / 2; }
      mesh(new THREE.BoxGeometry(0.015, 0.3, 0.015), gold, halo, 0, 0.13, 0);
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.02, 0.14, 6), gold, J.head, Math.sin(a) * 0.1, 0.14, Math.cos(a) * 0.1); }
    } else {   // l'Archonte : casque ailé, ailes, auréole
      mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, J.head, 0, 0.03, 0).scale.set(0.95, 1.12, 1.05);
      halo = mesh(new THREE.TorusGeometry(0.24, 0.014, 6, 40), gold, J.head, 0, 0.1, -0.16);
      for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.1, 0.48, -0.12); wings.push(wj);
        for (let i = 0; i < 8; i++) { const w = mesh(wingGeo(), gold, wj); w.scale.setScalar(1 - i * 0.07); w.rotation.set(0.25, sx * 0.3, -sx * (0.4 + i * 0.2)); w.position.set(sx * i * 0.02, -i * 0.02, -i * 0.01); } }
    }
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.6, 8), bronze, wpn, 0, -0.3, 0);
    const short = type === 'reine' || type === 'heraut', blade = mesh(bladeGeo(short ? 0.3 : 0.55, short ? 0.06 : 0.11), gold, wpn, 0, short ? -1.1 : -1.02, 0); blade.rotation.x = Math.PI;
    if (type === 'triton') for (const s of [-1, 1]) { const p = mesh(bladeGeo(0.22, 0.04), gold, wpn, s * 0.07, -1.0, 0); p.rotation.x = Math.PI; }   // les deux autres dents du trident
    if (type === 'thanatos' || type === 'cronos') { const sc = mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 24, Math.PI * 0.8), gold, wpn, 0.3, 0.45, 0); sc.rotation.set(0, Math.PI / 2, 0.4); }   // la faux
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: blade, tipLen: short ? -1.4 : -1.55, wings: wings.length ? wings : null, halo }); return F;
  }
  // ---- les autres créatures du temple
  const eyeM = c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 3 });
  const horn = (parent, sx, y, len, curl, m) => { const h = mesh(new THREE.TorusGeometry(len, 0.022, 6, 14, curl), m, parent, sx * 0.07, y, -0.01); h.rotation.set(0, sx > 0 ? 0 : Math.PI, 0.3); return h; };
  if (type === 'hoplite') {   // un soldat de marbre : casque corinthien à crête, grand bouclier rond d'or, longue lance
    const mat = stoneMat('marbre', { seed: seed + 31 }), F = rig(1.05, mat, { broad: 1.05 }), J = F.J;
    mesh(skirtGeo(0.16, 0.25, 0.33), mat, J.hips, 0, -0.16, 0).scale.set(1, 1, 0.8);
    mesh(new THREE.SphereGeometry(0.135, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.7), bronzeMat(), J.head, 0, 0.02, 0).scale.set(0.95, 1.2, 1.08);
    const crest = mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 20, Math.PI), clothMat(0x9a1a1a), J.head, 0, 0.09, 0); crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1.2, 1.4);
    const shl = joint(J.elL, 0.07, -0.15, 0.02); shl.rotation.set(0, Math.PI / 2, Math.PI / 2);
    mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 36), bronzeMat(), shl).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.36, 0.018, 6, 40), gold, shl);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mesh(new THREE.SphereGeometry(0.03, 6, 5), gold, shl, Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.02); }
    const wpn = joint(J.handR, 0, -0.02, 0); mesh(new THREE.CylinderGeometry(0.016, 0.016, 2.0, 6), bronzeMat(), wpn, 0, -0.45, 0);
    const tip = mesh(bladeGeo(0.3, 0.07), gold, wpn, 0, -1.45, 0); tip.rotation.x = Math.PI;
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: -1.75 }); return F;
  }
  if (type === 'satyre' || type === 'minotaure') {   // le satyre : petit, cornes de bouc, pattes de chèvre ; le Minotaure : géant à tête de taureau, hache double
    const big = type === 'minotaure', mat = stoneMat(big ? 'noir' : 'bronze', { seed: seed + 37 }), F = rig(big ? 1.75 : 0.9, mat, { broad: big ? 1.3 : 0.95 }), J = F.J;
    mesh(skirtGeo(0.16, 0.24, big ? 0.3 : 0.2), clothMat(big ? 0x3a2410 : 0x5a3a18), J.hips, 0, -0.12, 0).scale.set(1.05, 1, 0.85);
    if (big) {   // un museau, de grandes cornes d'or, un anneau au nez
      mesh(new THREE.SphereGeometry(0.09, 14, 10), mat, J.head, 0, -0.03, 0.1).scale.set(1, 0.8, 1.2);
      mesh(new THREE.TorusGeometry(0.035, 0.008, 5, 14), gold, J.head, 0, -0.07, 0.19);
      for (const sx of [-1, 1]) { const h = mesh(new THREE.ConeGeometry(0.035, 0.36, 8), gold, J.head, sx * 0.2, 0.12, 0); h.rotation.z = -sx * 1.1; h.rotation.x = -0.3; }
    } else {
      for (const sx of [-1, 1]) horn(J.head, sx, 0.1, 0.09, Math.PI * 1.1, gold);
      for (const sx of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.03, 0.09, 6), mat, J.head, sx * 0.11, 0.04, -0.01); e.rotation.z = -sx * 1.3; }
      mesh(new THREE.ConeGeometry(0.03, 0.09, 6), mat, J.head, 0, -0.12, 0.08).rotation.x = Math.PI;   // la barbiche
    }
    for (const k of ['L', 'R']) {   // des jambes poilues, des sabots
      for (let i = 0; i < 5; i++) { const tuft = mesh(new THREE.ConeGeometry(0.06, 0.12, 6), mat, J['kn' + k], (i % 2 - 0.5) * 0.04, -0.06 - i * 0.07, 0.02); tuft.rotation.x = Math.PI; }
      mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.07, 10), stoneMat('noir', { seed: 2 }), J['kn' + k], 0, -0.47, 0.02);
    }
    const wpn = joint(J.handR, 0, -0.02, 0); let tip;
    if (big) { mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.2, 8), bronzeMat(), wpn, 0, -0.5, 0);
      const ax = new THREE.CylinderGeometry(0.3, 0.3, 0.025, 24, 1, false, -0.9, 1.8);
      for (const r of [0, Math.PI]) { const b = mesh(ax, gold, wpn, 0, -1.0, 0); b.rotation.set(0, r, Math.PI / 2); }
      tip = mesh(new THREE.SphereGeometry(0.05, 8, 6), gold, wpn, 0, -1.0, 0);
    } else { mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.6, 8), stoneMat('pierre', { seed }), wpn, 0, -0.25, 0); tip = mesh(new THREE.SphereGeometry(0.05, 8, 6), gold, wpn, 0, -0.55, 0); }
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: big ? -1.2 : -0.55 }); return F;
  }
  if (type === 'harpie') {   // une femme-oiseau de bronze : grandes ailes d'or, serres, cheveux en plumes
    const mat = stoneMat('bronze', { seed: seed + 41 }), F = rig(0.9, mat, { broad: 0.85 }), J = F.J;
    for (let i = 0; i < 5; i++) { const c = mesh(new THREE.ConeGeometry(0.04, 0.26, 6), gold, J.head, (i - 2) * 0.04, 0.06, -0.08); c.rotation.x = -1.3 - Math.abs(i - 2) * 0.1; }
    const wings = [];
    for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.12, 0.45, -0.1); wings.push(wj);
      for (let i = 0; i < 6; i++) { const w = mesh(wingGeo(), gold, wj); w.scale.setScalar(0.85 - i * 0.08); w.rotation.set(0.2, sx * 0.25, -sx * (0.9 + i * 0.25)); } }
    for (const k of ['L', 'R']) for (let i = 0; i < 3; i++) { const c = mesh(new THREE.ConeGeometry(0.015, 0.09, 5), gold, J['kn' + k], (i - 1) * 0.03, -0.48, 0.06); c.rotation.x = Math.PI * 0.7; }
    const wpn = joint(J.handR, 0, -0.02, 0); const tip = mesh(new THREE.ConeGeometry(0.02, 0.2, 5), gold, wpn, 0, -0.1, 0); tip.rotation.x = Math.PI;
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: -0.2, wings }); return F;
  }
  if (type === 'meduse') {   // la Méduse : une robe longue, des serpents de bronze à la place des cheveux, des yeux verts
    const mat = stoneMat('bronze', { seed: seed + 43 }), F = rig(1.0, mat, { broad: 0.9 }), J = F.J, eye = eyeM(0x7dff9a);
    mesh(skirtGeo(0.17, 0.38, 0.95), mat, J.hips, 0, -0.43, 0).scale.set(1, 1, 0.85);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, sn = mesh(new THREE.TorusGeometry(0.07, 0.014, 5, 10, Math.PI * 1.2), stoneMat('bronze', { seed: i }), J.head, Math.sin(a) * 0.1, 0.08 + (i % 2) * 0.03, Math.cos(a) * 0.1 - 0.02); sn.rotation.set(Math.PI / 2 + 0.6, a, 0); }
    for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.018, 8, 6), eye, J.head, sx * 0.04, 0.035, 0.105);
    const wpn = joint(J.handR, 0, -0.02, 0); const tip = mesh(new THREE.SphereGeometry(0.03, 8, 6), eye, wpn, 0, -0.03, 0);
    Object.assign(F, { glow: [gold, eye], wpn, mat, kind: type, tip, tipLen: -0.05 }); return F;
  }
  if (type === 'cyclope') {   // un géant de marbre : un seul grand œil d'or au milieu du front, une massue
    const mat = stoneMat('marbre', { seed: seed + 47 }), F = rig(1.85, mat, { broad: 1.3 }), J = F.J, eye = eyeM(0xffb43a);
    mesh(skirtGeo(0.2, 0.3, 0.3), clothMat(0x4a3220), J.hips, 0, -0.14, 0).scale.set(1.1, 1, 0.85);
    mesh(new THREE.SphereGeometry(0.05, 14, 10), eye, J.head, 0, 0.05, 0.095);
    mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 18), gold, J.head, 0, 0.05, 0.1);
    for (const k of ['L', 'R']) mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 18), gold, J['el' + k], 0, -0.2, 0).rotation.x = Math.PI / 2;
    const wpn = joint(J.handR, 0, -0.02, 0);
    const club = mesh(lathe([[0.001, -0.7], [0.1, -0.66], [0.13, -0.5], [0.09, -0.2], [0.04, 0], [0.001, 0.02]], 12), stoneMat('pierre', { seed: seed + 2 }), wpn);
    for (let i = 0; i < 6; i++) mesh(new THREE.ConeGeometry(0.025, 0.08, 5), gold, wpn, Math.sin(i) * 0.11, -0.55 + (i % 3) * 0.06, Math.cos(i) * 0.11).rotation.set(Math.cos(i), 0, Math.sin(i));
    Object.assign(F, { glow: [gold, eye], wpn, mat, kind: type, tip: club, tipLen: -0.7 }); return F;
  }
  if (type === 'hydre' || type === 'hydrillon') {   // l'Hydre : un corps bas sur quatre pattes, trois longs cous ; la tête seule quand elle s'est brisée
    const small = type === 'hydrillon', mat = stoneMat('bronze', { seed: seed + 53 }), F = bare(), J = F.J, eye = eyeM(0x9aff5a);
    F.body.scale.setScalar(small ? 0.6 : 1.1);
    J.torso.position.set(0, -0.42, 0);
    mesh(new THREE.SphereGeometry(0.32, 20, 14), mat, J.torso).scale.set(1, 0.7, 1.3);
    for (const [k, x, z] of [['shL', -0.22, 0.25], ['shR', 0.22, 0.25], ['thL', -0.22, -0.25], ['thR', 0.22, -0.25]]) { J[k].position.set(x, -0.05, z); mesh(limbGeo(0.36, 0.07, 0.05), mat, J[k]); }
    const heads = small ? [0] : [-0.5, 0, 0.5]; let tip = null;
    for (const a of heads) {
      const neck = joint(J.torso, Math.sin(a) * 0.15, 0.1, 0.3); neck.rotation.set(-0.5, a, 0);
      const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.4, 0.1), new THREE.Vector3(0, 0.55, 0.35));
      mesh(new THREE.TubeGeometry(curve, 12, 0.06, 8), mat, neck);
      const hd = mesh(new THREE.ConeGeometry(0.09, 0.24, 8), mat, neck, 0, 0.56, 0.45); hd.rotation.x = Math.PI / 2;
      for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.018, 6, 5), eye, neck, sx * 0.05, 0.6, 0.42);
      for (const sx of [-1, 1]) { const c = mesh(new THREE.ConeGeometry(0.015, 0.1, 5), gold, neck, sx * 0.05, 0.64, 0.36); c.rotation.x = -0.6; }
      tip ??= hd;
    }
    mesh(new THREE.ConeGeometry(0.1, 0.5, 8), mat, J.torso, 0, 0, -0.5).rotation.x = -Math.PI / 2;   // la queue
    const wpn = joint(J.torso, 0, 0.6, 0.6);
    Object.assign(F, { glow: [gold, eye], wpn, mat, kind: type, tip, tipLen: 0 }); return F;
  }
  if (type === 'pretresse') {   // une prêtresse de marbre blanc : voile, longue robe, une coupe d'or qui luit
    const mat = stoneMat('marbre', { seed: seed + 59 }), F = rig(0.98, mat, { broad: 0.88 }), J = F.J, glowM = eyeM(0xb8ffcf);
    mesh(skirtGeo(0.17, 0.4, 0.98), mat, J.hips, 0, -0.45, 0).scale.set(1, 1, 0.85);
    const veil = mesh(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mat, J.head, 0, 0.025, -0.025); veil.scale.set(1.05, 1.25, 1.15);
    mesh(new THREE.TorusGeometry(0.11, 0.01, 6, 28), gold, J.head, 0, 0.085, 0).rotation.x = Math.PI / 2 - 0.2;
    const wpn = joint(J.handR, 0, -0.02, 0);
    mesh(lathe([[0.001, 0], [0.03, 0.005], [0.012, 0.03], [0.012, 0.1], [0.07, 0.15], [0.08, 0.2], [0.001, 0.19]], 16), gold, wpn, 0, -0.05, 0).rotation.x = Math.PI;
    const tip = mesh(new THREE.SphereGeometry(0.055, 12, 8), glowM, wpn, 0, -0.22, 0);
    Object.assign(F, { glow: [gold, glowM], wpn, mat, kind: type, tip, tipLen: -0.22 }); return F;
  }
  if (type === 'automate') {   // une machine de bronze : buste en caisson, une roue dentée qui tourne dans le dos, une fente d'œil
    const mat = stoneMat('bronze', { seed: seed + 61 }), F = rig(1.15, mat, { broad: 1.2 }), J = F.J, eye = eyeM(0xff7a2a);
    mesh(new THREE.BoxGeometry(0.46, 0.4, 0.34), bronzeMat(), J.torso, 0, 0.32, 0);
    for (const y of [0.16, 0.48]) for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.02, 6, 5), gold, J.torso, sx * 0.2, y, 0.17);
    mesh(new THREE.BoxGeometry(0.16, 0.025, 0.02), eye, J.head, 0, 0.04, 0.11);
    mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), bronzeMat(), J.head, 0, 0.03, 0);
    const gear = joint(J.torso, 0, 0.36, -0.22);
    mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), gold, gear).rotation.x = Math.PI / 2;
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, tth = mesh(new THREE.BoxGeometry(0.06, 0.08, 0.04), gold, gear, Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0); tth.rotation.z = a; }
    const wpn = joint(J.handR, 0, -0.02, 0); const tip = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 10), bronzeMat(), wpn, 0, -0.06, 0);
    Object.assign(F, { glow: [gold, eye], wpn, mat, kind: type, tip, tipLen: -0.15, halo: gear, haloAxis: 'z' }); return F;
  }
  if (type === 'braise') {   // un petit feu vivant : un cœur de braise, des flammes, deux bras de fumée
    const F = bare(), J = F.J, fire = new THREE.MeshStandardMaterial({ color: 0xffa040, emissive: 0xff5a10, emissiveIntensity: 2.4 }), mat = stoneMat('noir', { seed });
    J.torso.position.set(0, -0.15, 0);
    mesh(new THREE.IcosahedronGeometry(0.2, 1), fire, J.torso, 0, 0.1, 0);
    mesh(new THREE.IcosahedronGeometry(0.24, 0), mat, J.torso, 0, 0.1, 0).scale.set(1, 0.5, 1);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, c = mesh(new THREE.ConeGeometry(0.06, 0.3, 6), fire, J.torso, Math.sin(a) * 0.1, 0.32, Math.cos(a) * 0.1); c.rotation.set(Math.cos(a) * 0.4, 0, -Math.sin(a) * 0.4); }
    for (const [k, sx] of [['shL', -1], ['shR', 1]]) { J[k].position.set(sx * 0.2, 0.15, 0); mesh(limbGeo(0.22, 0.04, 0.02), mat, J[k]); }
    const wpn = joint(J.torso, 0, 0.1, 0.2);
    Object.assign(F, { glow: [fire], wpn, mat, kind: type, tip: wpn, tipLen: 0 }); return F;
  }
  if (type === 'sphinx' || type === 'lynx') {   // à quatre pattes : le Sphinx (marbre doré, coiffe rayée, ailes) ; le Lynx (bronze, oreilles en pinceau, queue courte)
    const sph = type === 'sphinx', mat = stoneMat(sph ? 'marbre' : 'bronze', { seed: seed + 67 }), F = rig(sph ? 1.55 : 0.85, mat, { broad: sph ? 1.15 : 0.9 }), J = F.J;
    if (sph) { const u = mat.userData.u; u.uVein.value.set(0xe0a93e); u.uGold.value = 0.7; }
    if (sph) {
      const nem = mesh(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, J.head, 0, 0.02, -0.02); nem.scale.set(1.1, 1.1, 1.15);
      for (const sx of [-1, 1]) { const f = mesh(new THREE.BoxGeometry(0.06, 0.26, 0.1), gold, J.head, sx * 0.13, -0.1, -0.02); f.rotation.z = sx * 0.12; }
      for (let i = 0; i < 5; i++) mesh(new THREE.TorusGeometry(0.152, 0.006, 4, 24, Math.PI), bronzeMat(), J.head, 0, 0.02 + i * 0.03, -0.02).rotation.set(0, Math.PI / 2, 0);
      for (const sx of [-1, 1]) { const wj = joint(J.torso, sx * 0.12, 0.42, -0.1);
        for (let i = 0; i < 6; i++) { const w = mesh(wingGeo(), gold, wj); w.scale.setScalar(0.8 - i * 0.07); w.rotation.set(-0.9, sx * 0.3, -sx * (0.4 + i * 0.18)); } }
    } else {
      for (const sx of [-1, 1]) { const e = mesh(new THREE.ConeGeometry(0.04, 0.14, 4), mat, J.head, sx * 0.07, 0.14, -0.01); e.rotation.z = -sx * 0.25; mesh(new THREE.ConeGeometry(0.008, 0.06, 3), stoneMat('noir', { seed }), J.head, sx * 0.08, 0.24, -0.01); }
      mesh(new THREE.SphereGeometry(0.06, 10, 8), mat, J.head, 0, -0.03, 0.09).scale.set(1, 0.7, 1);
      for (let i = 0; i < 6; i++) { const m = mesh(new THREE.ConeGeometry(0.05, 0.14, 5), mat, J.head, Math.sin(i - 2.5) * 0.12, -0.08, -0.02); m.rotation.z = (i - 2.5) * 0.4; m.rotation.x = Math.PI; }
    }
    const tail = mesh(new THREE.ConeGeometry(0.05, sph ? 0.7 : 0.25, 8), mat, J.hips, 0, 0.0, -0.18); tail.rotation.x = -Math.PI * 0.7;
    for (const k of ['L', 'R']) for (let i = 0; i < 3; i++) { const c = mesh(new THREE.ConeGeometry(0.014, 0.07, 5), gold, J['hand' + k], (i - 1) * 0.03, -0.05, 0.04); c.rotation.x = Math.PI * 0.6; }
    const wpn = joint(J.handR, 0, -0.04, 0);
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip: wpn, tipLen: 0 }); return F;
  }
  if (type === 'golem') {   // un golem d'obsidienne : des blocs de pierre posés sur le corps, une fêlure de lave au milieu
    const mat = stoneMat('noir', { seed: seed + 71 }), F = rig(1.7, mat, { broad: 1.35 }), J = F.J, lava = eyeM(0xff6a20), rock = stoneMat('pierre', { seed: seed + 5 });
    for (const [j, w, h, d, y] of [['torso', 0.5, 0.3, 0.36, 0.38], ['torso', 0.4, 0.18, 0.3, 0.12], ['head', 0.22, 0.2, 0.22, 0.03], ['shL', 0.2, 0.18, 0.2, -0.05], ['shR', 0.2, 0.18, 0.2, -0.05], ['elL', 0.16, 0.22, 0.16, -0.22], ['elR', 0.16, 0.22, 0.16, -0.22], ['knL', 0.16, 0.25, 0.16, -0.22], ['knR', 0.16, 0.25, 0.16, -0.22]]) {
      const b = mesh(new THREE.BoxGeometry(w, h, d), rock, J[j], 0, y, 0); b.rotation.set(seed * 0.1 % 0.2, (y * 7) % 0.4, 0); }
    mesh(new THREE.BoxGeometry(0.08, 0.24, 0.02), lava, J.torso, 0.02, 0.32, 0.19).rotation.z = 0.3;
    mesh(new THREE.BoxGeometry(0.1, 0.02, 0.02), lava, J.head, 0, 0.04, 0.12);
    for (const k of ['L', 'R']) mesh(new THREE.DodecahedronGeometry(0.11, 0), rock, J['hand' + k], 0, -0.04, 0);
    const wpn = joint(J.handR, 0, -0.04, 0);
    Object.assign(F, { glow: [gold, lava], wpn, mat, kind: type, tip: wpn, tipLen: 0 }); return F;
  }
  if (type === 'coeur') {   // le Cœur du temple : un grand cœur de marbre veiné de rouge, pris dans trois anneaux d'or, des artères plongées dans le sol
    const mat = stoneMat('marbre', { seed: seed + 41 }); mat.color.setHex(0xc98478); const u = mat.userData.u; u.uVein.value.set(0xd02a14); u.uGold.value = 1; u.uVeinW.value = 0.16;
    const F = bare(), J = F.J, beat = joint(J.torso, 0, 1.55, 0);
    const lobe = new THREE.SphereGeometry(0.8, 32, 24);
    for (const sx of [-1, 1]) mesh(lobe, mat, beat, sx * 0.46, 0.32, 0).scale.set(1, 1, 0.78);
    const tip = mesh(new THREE.ConeGeometry(1.16, 1.75, 40, 1), mat, beat, 0, -0.62, 0); tip.rotation.x = Math.PI; tip.scale.set(1, 1, 0.66);
    for (const [x, h] of [[-0.35, 0.8], [0.2, 1.0], [0.55, 0.6]]) { const t = mesh(new THREE.CylinderGeometry(0.15, 0.2, h, 16), mat, beat, x, 0.9 + h / 2, -0.1); t.rotation.z = -x * 0.5;
      mesh(new THREE.TorusGeometry(0.15, 0.03, 6, 18), gold, t, 0, h / 2, 0).rotation.x = Math.PI / 2; }
    for (let i = 0; i < 4; i++) {   // les artères : des tubes qui descendent du cœur jusqu'au sol
      const a = i / 4 * Math.PI * 2 + 0.4, c = new THREE.CatmullRomCurve3([new THREE.Vector3(Math.sin(a) * 0.5, -0.4, Math.cos(a) * 0.3), new THREE.Vector3(Math.sin(a) * 1.5, -1.2, Math.cos(a) * 1.3), new THREE.Vector3(Math.sin(a) * 2.3, -2.55, Math.cos(a) * 2.1)]);
      mesh(new THREE.TubeGeometry(c, 20, 0.11, 8), mat, beat); }
    const halo = joint(beat, 0, 0, 0);
    for (const [rx, rz] of [[Math.PI / 2, 0], [Math.PI / 2 + 0.7, 0.4], [Math.PI / 2 - 0.7, -0.4]]) { const r = mesh(new THREE.TorusGeometry(1.75, 0.035, 6, 72), gold, halo); r.rotation.set(rx, 0, rz); }
    const wpn = joint(beat, 0, 0, 0);
    Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: 0, halo, haloAxis: 'y', beat }); return F;
  }
  if (type === 'astre' || type === 'neant' || type === 'sculpteur') {   // l'Astre déchu (marbre doré, un soleil derrière lui, une étoile à la main) ; le Néant (obsidienne veinée de violet, une capuche, un astre noir et trois anneaux)
    const astre = type === 'astre', mat = stoneMat(astre || type === 'sculpteur' ? 'marbre' : 'noir', { seed: seed + 53 }), u = mat.userData.u;
    if (type === 'sculpteur') { u.uVein.value.set(0x4fc8a0); u.uGold.value = 0.7; u.uVeinW.value = 0.11; } else if (astre) { u.uVein.value.set(0xe0a93e); u.uGold.value = 0.9; u.uVeinW.value = 0.12; } else { u.uVein.value.set(0x9a5aff); u.uGold.value = 1; u.uVeinW.value = 0.1; }
    const F = rig(astre ? 2.45 : 2.7, mat, { broad: astre ? 0.95 : 1.08 }), J = F.J, glowM = astre ? gold : type === 'sculpteur' ? new THREE.MeshStandardMaterial({ color: 0x9fffd0, emissive: 0x3fd8a0, emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.3 }) : new THREE.MeshStandardMaterial({ color: 0x8a5aff, emissive: 0x6a3aff, emissiveIntensity: 0.8, metalness: 0.4, roughness: 0.3 });
    mesh(skirtGeo(0.17, 0.42, 0.9), mat, J.hips, 0, -0.42, 0).scale.set(1, 1, 0.9);
    const halo = joint(J.head, 0, 0.08, -0.22);
    if (astre) {
      mesh(new THREE.TorusGeometry(0.42, 0.02, 6, 56), gold, halo);
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = mesh(new THREE.ConeGeometry(0.03, i % 2 ? 0.22 : 0.38, 6), gold, halo, Math.cos(a) * (0.42 + (i % 2 ? 0.11 : 0.19)), Math.sin(a) * (0.42 + (i % 2 ? 0.11 : 0.19)), 0); r.rotation.z = a - Math.PI / 2; }
      mesh(new THREE.SphereGeometry(0.13, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), gold, J.head, 0, 0.03, 0).scale.set(0.95, 1.12, 1.05);
    } else {
      mesh(new THREE.SphereGeometry(0.16, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), mat, J.head, 0, 0.02, -0.02).scale.set(1, 1.2, 1.15);
      const tipH = mesh(new THREE.ConeGeometry(0.1, 0.2, 14), mat, J.head, 0, 0.2, -0.11); tipH.rotation.x = -0.9;
      for (const sx of [-1, 1]) mesh(new THREE.SphereGeometry(0.018, 8, 6), glowM, J.head, sx * 0.04, 0.03, 0.105);
      mesh(new THREE.SphereGeometry(0.2, 24, 16), new THREE.MeshStandardMaterial({ color: 0x050308, roughness: 0.1, metalness: 0.2 }), halo, 0, 0.25, 0);
      for (const [rx, rz] of [[0.3, 0], [1.2, 0.5], [-0.9, -0.6]]) { const r = mesh(new THREE.TorusGeometry(0.34, 0.012, 6, 48), glowM, halo, 0, 0.25, 0); r.rotation.set(rx, 0, rz); }
      for (const k of ['L', 'R']) { const sk = mesh(sickleGeo(), glowM, J['hand' + k], 0, -0.02, 0.02); sk.scale.setScalar(1.3); }
    }
    const wpn = joint(J.handR, 0, -0.02, 0);
    const star = mesh(astre ? new THREE.OctahedronGeometry(0.13, 0) : new THREE.IcosahedronGeometry(0.08, 0), glowM, wpn, 0, -0.12, 0);
    Object.assign(F, { glow: [glowM], wpn, mat, kind: type, tip: star, tipLen: -0.12, halo }); return F;
  }
  // la Sentinelle : un hoplite, casque à crête d'or, une lance et un petit bouclier
  const mat = stoneMat('marbre', { seed });
  const F = rig(1.03, mat), J = F.J;
  mesh(skirtGeo(0.16, 0.25, 0.34), mat, J.hips, 0, -0.17, 0).scale.set(1, 1, 0.8);
  mesh(new THREE.SphereGeometry(0.128, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), mat, J.head, 0, 0.04, 0).scale.set(0.95, 1.1, 1.05);
  const crest = mesh(new THREE.TorusGeometry(0.14, 0.025, 6, 20, Math.PI), gold, J.head, 0, 0.06, 0); crest.rotation.y = Math.PI / 2; crest.scale.set(1, 1.2, 1.6);
  const wpn = joint(J.handR, 0, -0.02, 0);
  mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.7, 6), bronzeMat(), wpn, 0, -0.35, 0);
  const tip = mesh(new THREE.ConeGeometry(0.045, 0.24, 4), gold, wpn, 0, -1.3, 0); tip.rotation.x = Math.PI;
  const shl = joint(J.elL, 0.06, -0.14, 0.02);
  const disc = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 28), bronzeMat(), shl); disc.rotation.z = Math.PI / 2;
  mesh(new THREE.TorusGeometry(0.2, 0.01, 5, 32), gold, shl).rotation.y = Math.PI / 2;
  Object.assign(F, { glow: [gold], wpn, mat, kind: type, tip, tipLen: -1.2 }); return F;
}

// ---- les poses. Une pose : des angles par articulation ; on glisse doucement de la pose actuelle à la pose voulue
const JOINTS = ['hips', 'torso', 'head', 'shL', 'elL', 'shR', 'elR', 'thL', 'knL', 'thR', 'knR'];
export const POSE0 = () => ({ y: 0, hips: [0, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], shL: [0, 0, 0.12], elL: [-0.15, 0, 0], shR: [0, 0, -0.12], elR: [-0.15, 0, 0],
  thL: [0, 0, 0], knL: [0, 0, 0], thR: [0, 0, 0], knR: [0, 0, 0] });
export function applyPose(F, P, k) {
  for (const j of JOINTS) { const r = F.J[j].rotation, a = P[j]; r.x += (a[0] - r.x) * k; r.y += (a[1] - r.y) * k; r.z += (a[2] - r.z) * k; }
  F.J.hips.position.y += (0.98 + P.y - F.J.hips.position.y) * k;
}
const ease = t => t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2, outE = t => 1 - (1 - t) ** 3;
const cl = t => t < 0 ? 0 : t > 1 ? 1 : t;

// la marche ou la course : phase (en tours de jambe) et vitesse (0 à 1)
function walk(P, ph, v) {
  const s = Math.sin(ph), c = Math.cos(ph);
  P.thL[0] = -s * 0.75 * v; P.thR[0] = s * 0.75 * v;
  P.knL[0] = Math.max(0, c) * 1.1 * v + 0.05; P.knR[0] = Math.max(0, -c) * 1.1 * v + 0.05;
  P.y = -Math.abs(Math.cos(ph)) * 0.05 * v + 0.01 * v;
  P.hips[1] = s * 0.12 * v; P.torso[1] = -s * 0.18 * v; P.torso[0] = 0.14 * v;
  P.shL[0] = s * 0.6 * v; P.shR[0] = -s * 0.5 * v;
}
function breathe(P, t) { const b = Math.sin(t * 1.9) * 0.025; P.torso[0] += b; P.head[0] -= b * 0.6; P.shL[2] += b; P.shR[2] -= b; }

// le héros, d'après l'état de la simulation. H : le héros de la simulation ; tick : le temps (s) ; speed : sa vitesse (m/s)
export function heroPose(H, G, tick, speed, ph) {
  const P = POSE0(); const v = Math.min(1, speed / 6.4);
  walk(P, ph, v); breathe(P, tick);
  P.torso[0] += 0.07 * v; P.head[0] -= 0.06 * v;   // il se penche un peu plus dans sa course
  // garde : glaive un peu levé devant, bouclier au flanc
  P.shR = [-0.55 + P.shR[0] * 0.4, 0, -0.18]; P.elR = [-0.9, 0, 0];
  P.shL = [-0.3 + P.shL[0] * 0.3, 0, 0.35]; P.elL = [-1.2, 0, 0];
  const bow = !G.combo[0].range, fists = G.combo[0].pose === 'poingR', dual = (G.hero === 'nerea' || G.dual) && !bow;
  if (bow) { P.shL = [-0.5 + P.shL[0] * 0.3, 0, 0.3]; P.elL = [-0.4, 0, 0]; P.shR = [-0.3, 0, -0.2]; P.elR = [-0.5, 0, 0]; }   // l'arc tenu bas
  else if (dual) { P.shL = [-0.55 + P.shL[0] * 0.4, 0, 0.18]; P.elL = [-0.9, 0, 0]; }                                    // les deux lames devant
  if (fists) { P.shR = [-0.95, 0, -0.3]; P.elR = [-2.1, 0, 0]; P.shL = [-0.95, 0, 0.3]; P.elL = [-2.1, 0, 0]; }            // la garde du lutteur
  const t = H.t;
  if (H.st === 'atk') {
    const m = G.combo[H.k], wind = cl(t / m.start), act = cl((t - m.start) / m.act), back = cl((t - m.start - m.act) / m.rec);
    const sweep = act > 0 ? outE(act) : 0;
    let left = false;
    if (m.pose === 'tourbillon') {   // il tourne sur lui-même, bras ouverts, l'arme fauche tout autour
      const coil = ease(wind); left = true;
      P.hips[1] = lerp(0.7 * coil, 0.7 - Math.PI * 2, sweep); P.torso[1] = 0.25 * (1 - sweep);
      P.shR = [-0.3, 0, lerp(-0.6, -1.45, Math.max(coil, sweep))]; P.elR = [-0.15, 0, 0]; P.shL = [-0.3, 0, lerp(0.6, 1.45, Math.max(coil, sweep))]; P.elL = [-0.15, 0, 0];
      P.y = -0.14 * coil * (1 - sweep); P.knL[0] = 0.4 * coil; P.knR[0] = 0.4 * coil;
    } else if (m.pose === 'tir') {   // l'arc : bras gauche tendu, la main droite tire la corde jusqu'à l'épaule, puis lâche
      const draw = ease(wind); left = true;
      P.shL = [-1.55, 0.12, 0.1]; P.elL = [-0.04, 0, 0]; P.shR = [-1.45, lerp(0, 0.95, draw) * (1 - sweep), -0.1]; P.elR = [lerp(-0.3, -2.1, draw) * (1 - sweep), 0, 0];
      P.torso[1] = 0.5; P.hips[1] = 0.25; P.thL[0] = -0.25; P.thR[0] = 0.2;
    } else if (m.pose === 'poingR' || m.pose === 'poingL') {   // le coup de poing : l'épaule recule, puis le bras part droit
      const w = ease(wind), go = sweep, sg = m.pose === 'poingR' ? 1 : -1, k = sg > 0 ? 'R' : 'L'; left = sg < 0;
      P['sh' + k] = [lerp(lerp(-0.95, -0.7, w), -1.6, go), sg * lerp(0.3 * w, 0, go), -0.1 * sg]; P['el' + k] = [lerp(lerp(-2.1, -2.3, w), -0.06, go), 0, 0];
      P.torso[1] = sg * lerp(0.35 * w, -0.45, go); P.hips[1] = P.torso[1] * 0.35; P.torso[0] = 0.15 * go;
      P.thL[0] = -0.35 * go; P.knL[0] = 0.3 * go; P.thR[0] = 0.3 * go;
    } else if (dual && m.pose === 'gauche') {   // Néréa : le revers part de la main gauche, avec la seconde dague
      const a = lerp(lerp(0, -1.25, ease(wind)), 1.35, sweep); left = true;
      P.shL = [-1.45, a, 0.25]; P.elL = [-0.25, 0, 0]; P.torso[1] = a * 0.55; P.hips[1] = a * 0.2; P.shR = [-0.6, 0, -0.3]; P.elR = [-1.0, 0, 0];
    } else if (m.pose === 'estoc') {   // l'estoc : le bras recule, puis se tend d'un coup droit devant
      const back0 = ease(wind), go = sweep;
      P.shR = [lerp(lerp(-0.7, -0.95, back0), -1.6, go), lerp(0.35 * back0, 0, go), -0.1]; P.elR = [lerp(lerp(-0.9, -1.7, back0), -0.04, go), 0, 0];
      P.torso[1] = lerp(0.4 * back0, -0.35, go); P.hips[1] = P.torso[1] * 0.4; P.torso[0] = 0.18 * go;
      P.thL[0] = -0.5 * go; P.knL[0] = 0.35 * go; P.thR[0] = 0.35 * go; P.knR[0] = 0.25 * go;
    } else if (m.pose === 'bond') {   // il se ramasse, bondit loin devant et retombe l'arme en avant
      const c = ease(wind), air = Math.sin(Math.PI * sweep); left = true;
      P.y = -0.25 * c * (1 - sweep) + 0.55 * air; P.torso[0] = lerp(0.35 * c, 0.6, sweep); P.thL[0] = lerp(0.6 * c, -0.9, sweep); P.knL[0] = lerp(1.0 * c, 0.4, sweep); P.thR[0] = lerp(0.6 * c, 0.5, sweep); P.knR[0] = lerp(1.0 * c, 1.1, sweep);
      P.shR = [lerp(-0.5, -3.0, c) * (1 - sweep) + -1.0 * sweep, 0, -0.2]; P.elR = [-0.2, 0, 0]; P.shL = [lerp(-0.5, -2.6, c) * (1 - sweep) + -0.9 * sweep, 0, 0.25]; P.elL = [-0.2, 0, 0];
    } else if (m.pose === 'revers') {   // un revers en tournant sur lui-même, le bras tendu
      const c = ease(wind); P.hips[1] = lerp(-0.6 * c, -0.6 + Math.PI * 1.5, sweep); P.torso[1] = -0.3 * (1 - sweep);
      P.shR = [-1.5, lerp(-0.9, 0.9, sweep), -0.4]; P.elR = [-0.1, 0, 0];
    } else if (m.pose === 'uppercut') {   // de très bas vers très haut : il soulève
      const c = ease(wind); P.y = -0.22 * c * (1 - sweep) + 0.08 * sweep; P.knL[0] = 0.7 * c * (1 - sweep); P.knR[0] = 0.7 * c * (1 - sweep); P.torso[0] = lerp(0.4 * c, -0.35, sweep);
      P.shR = [lerp(lerp(-0.4, 0.5, c), -2.9, sweep), 0, -0.2]; P.elR = [lerp(-1.2, -0.1, sweep), 0, 0];
    } else if (m.pose === 'croix') {   // les deux bras grands ouverts, puis croisés devant d'un coup
      const c = ease(wind); left = true; const o = lerp(1.2 * c, -0.7, sweep);
      P.shR = [-1.45, o, -0.2]; P.elR = [-0.2, 0, 0]; P.shL = [-1.45, -o, 0.2]; P.elL = [-0.2, 0, 0]; P.torso[0] = 0.25 * sweep; P.y = -0.08 * sweep;
    } else if (m.pose === 'balayage') {   // accroupi, l'arme rase le sol en faisant presque le tour
      const c = ease(wind); left = true; P.y = -0.28 * Math.max(c, sweep); P.knL[0] = 1.0 * Math.max(c, sweep); P.knR[0] = 1.0 * Math.max(c, sweep); P.thL[0] = -0.4; P.thR[0] = -0.4;
      P.hips[1] = lerp(0.8 * c, 0.8 - Math.PI * 1.7, sweep); P.shR = [-0.6, 0, -1.3]; P.elR = [-0.1, 0, 0]; P.shL = [-0.4, 0, 0.9]; P.elL = [-0.6, 0, 0];
    } else if (m.pose === 'lancer') {   // le bras part loin derrière la tête, puis lance devant
      const c = ease(wind); P.torso[1] = lerp(0.6 * c, -0.4, sweep); P.hips[1] = P.torso[1] * 0.4; P.torso[0] = lerp(-0.2 * c, 0.3, sweep);
      P.shR = [lerp(lerp(-0.8, -2.8, c), -1.3, sweep), lerp(0.4 * c, 0, sweep), -0.25]; P.elR = [lerp(-1.6 * c, -0.05, sweep), 0, 0];
      P.shL = [-1.1 * (1 - sweep) - 0.4, 0, 0.3]; P.elL = [-0.3, 0, 0]; P.thL[0] = -0.4 * sweep; P.thR[0] = 0.3 * sweep; left = true;
    } else if (m.pose === 'griffeR' || m.pose === 'griffeL') {   // un coup de griffe en diagonale, de haut à l'extérieur vers bas à l'intérieur
      const sg = m.pose === 'griffeR' ? 1 : -1, k = sg > 0 ? 'R' : 'L', c = ease(wind); left = sg < 0;
      P['sh' + k] = [lerp(lerp(-1.2, -2.5, c), -0.7, sweep), sg * lerp(0.6 * c, -0.7, sweep), -0.2 * sg]; P['el' + k] = [lerp(-0.6, -0.15, sweep), 0, 0];
      P.torso[1] = sg * lerp(0.35 * c, -0.4, sweep); P.torso[0] = 0.25 * sweep + 0.1; P.y = -0.1;
    } else if (m.pose === 'envol') {   // elle s'élève, bras ouverts, puis retombe en frappant
      const c = ease(wind), air = Math.sin(Math.PI * Math.min(1, c * 0.6 + sweep * 0.6)); left = true; P.y = 0.6 * air;
      P.shR = [lerp(-0.4, -2.2, c) * (1 - sweep) - 1.0 * sweep, 0, -0.9 * (1 - sweep)]; P.shL = [lerp(-0.4, -2.2, c) * (1 - sweep) - 1.0 * sweep, 0, 0.9 * (1 - sweep)]; P.elR = [-0.1, 0, 0]; P.elL = [-0.1, 0, 0];
      P.thL[0] = -0.3 * air; P.knL[0] = 0.8 * air; P.knR[0] = 0.9 * air; P.torso[0] = 0.4 * sweep;
    } else if (m.pose === 'eventail') {   // les deux bras s'ouvrent à plat, d'un grand geste
      const c = ease(wind); left = true; const o = lerp(-0.5 * c, 1.4, sweep);
      P.shR = [-1.4, -o, -0.25]; P.shL = [-1.4, o, 0.25]; P.elR = [-0.2, 0, 0]; P.elL = [-0.2, 0, 0]; P.torso[1] = 0.3 * (1 - sweep);
    } else if (m.pose === 'droite') {   // de la droite vers la gauche
      const a = lerp(lerp(0, 1.25, ease(wind)), -1.35, sweep);
      P.shR = [-1.45, a, -0.25]; P.elR = [-0.25, 0, 0]; P.torso[1] = a * 0.55; P.hips[1] = a * 0.2;
    } else if (m.pose === 'gauche') {   // de la gauche vers la droite, revers
      const a = lerp(lerp(-1.3, -1.45, ease(wind)), 1.35, sweep);
      P.shR = [-1.4, a, 0.2]; P.elR = [-0.35, 0, 0]; P.torso[1] = a * 0.55; P.hips[1] = a * 0.2;
    } else {   // le coup lourd : glaive levé haut, abattu en sautant
      const up = ease(wind), down = sweep;
      P.shR = [lerp(lerp(-0.6, -3.0, up), -0.85, down), 0, -0.15]; P.elR = [lerp(-0.4, -0.05, down), 0, 0];
      P.torso[0] = lerp(lerp(0, -0.25, up), 0.55, down); P.y = lerp(lerp(0, -0.1, up), -0.22, down) + Math.sin(Math.PI * cl((t - m.start + 4) / 8)) * 0.25 * (1 - back);
      P.thL[0] = -0.6 * down; P.knL[0] = 0.5 * down; P.thR[0] = 0.4 * down; P.knR[0] = 0.9 * down;
    }
    if (back > 0) { const k = ease(back) * 0.6; for (const j of left ? ['shR', 'elR', 'shL', 'elL', 'torso', 'hips'] : ['shR', 'elR', 'torso']) P[j] = P[j].map(x => x * (1 - k)); }
    if (!left && !fists) { P.shL = [-0.6, 0.3, 0.4]; P.elL = [-1.3, 0, 0]; }
  } else if (H.st === 'dodge') {
    const u = t / 17; const roll = Math.sin(Math.PI * u);
    P.torso[0] = 0.7 * roll; P.y = -0.35 * roll; P.thL[0] = -1.2 * roll; P.knL[0] = 1.6 * roll; P.thR[0] = -0.4 * roll; P.knR[0] = 1.8 * roll;
    P.shR = [-0.4, 0, -0.5 * roll]; P.shL = [-0.8 * roll, 0, 0.5]; P.head[0] = 0.3 * roll;
  } else if (H.st === 'parry' && (G.hero === 'nerea' || fists)) {   // les lames (ou les poings) croisées devant le visage
    const u = cl(t / 4);
    P.shL = [lerp(-0.5, -1.35, u), lerp(0, 0.6, u), 0.2]; P.elL = [lerp(-0.9, -1.3, u), 0, 0]; P.shR = [lerp(-0.5, -1.35, u), lerp(0, -0.6, u), -0.2]; P.elR = [lerp(-0.9, -1.3, u), 0, 0];
    P.torso[0] = 0.1; P.y = -0.06 * u; P.knL[0] = 0.3; P.knR[0] = 0.35;
  } else if (H.st === 'parry') {
    const u = cl(t / 4);   // bouclier levé devant, vite
    P.shL = [lerp(-0.3, -1.45, u), lerp(0, 0.75, u), 0.2]; P.elL = [lerp(-1.2, -0.55, u), 0, 0]; P.torso[1] = 0.35 * u; P.torso[0] = 0.12;
    P.shR = [-0.3, 0, -0.35]; P.elR = [-1.0, 0, 0]; P.y = -0.08 * u; P.thL[0] = -0.3; P.knL[0] = 0.35; P.thR[0] = 0.25; P.knR[0] = 0.4;
  } else if (H.st === 'throw' && G.shield.n) {   // Néréa lance ses dagues d'un revers du bras droit
    const u = cl(t / 5);
    P.shR = [lerp(-1.3, -1.6, u), lerp(0.9, -0.7, u), -0.2]; P.elR = [lerp(-1.6, -0.1, u), 0, 0]; P.torso[1] = lerp(0.6, -0.5, u);
  } else if (H.st === 'throw' && G.shield.r) {   // Thoros lève les bras et frappe le sol
    const u = cl(t / 7), d = u * u;
    P.shR = [lerp(-2.9, -0.7, d), 0, -0.25]; P.shL = [lerp(-2.9, -0.7, d), 0, 0.25]; P.elR = [-0.2, 0, 0]; P.elL = [-0.2, 0, 0];
    P.torso[0] = lerp(-0.2, 0.75, d); P.y = lerp(0.05, -0.3, d); P.thL[0] = -0.6 * d; P.knL[0] = 0.9 * d; P.thR[0] = -0.5 * d; P.knR[0] = 0.9 * d;
  } else if (H.st === 'throw') {
    const u = cl(t / 6);
    P.shL = [lerp(-1.2, -1.5, u), lerp(0.9, -0.6, u), 0.2]; P.elL = [lerp(-1.6, -0.1, u), 0, 0]; P.torso[1] = lerp(0.6, -0.5, u);
  } else if (H.st === 'hurt') {
    const r = Math.sin(Math.PI * cl(t / 16));
    P.torso[0] = -0.4 * r; P.head[0] = -0.3 * r; P.shL[2] = 0.6 * r; P.shR[2] = -0.6 * r; P.y = -0.06 * r;
  } else if (H.st === 'dead') {
    const u = outE(cl(t / 40));
    P.torso[0] = 0.9 * u; P.y = -0.55 * u; P.thL[0] = -1.4 * u; P.knL[0] = 2.2 * u; P.thR[0] = -1.1 * u; P.knR[0] = 2.0 * u; P.head[0] = 0.5 * u; P.shR[0] = 0.3 * u; P.shL[0] = 0.3 * u;
  }
  if (!H.shield && !G.shield.n && !G.shield.r) { P.shL = [P.shL[0] * 0.5, 0, 0.3]; P.elL = [-0.3, 0, 0]; }
  return P;
}

// un ennemi : F (de la simulation), T (son type)
// les gestes des nouvelles créatures empruntent ceux des anciennes
const ALIAS = { estoc: 'fente', heurt: 'charge', saut: 'bond', griffe: 'fente', griffes: 'balayage', plumes: 'javelot', pique: 'ruee', regard: 'rayon', morsure: 'fente',
  massue: 'frappe', oeil: 'rayon', rocher: 'amphore', crachat: 'orbes', soin: 'appel', tourelle: 'spirale', choc: 'frappe', brule: 'fente', tournoi: 'balayage', enigme: 'orbes', poings: 'frappe', eboulis: 'pluie' };
const POSE_AS = { chimere: 'lynx', asterion: 'minotaure', sibylle: 'pretresse', talos: 'golem', heraut: 'gardienne' };
export function foePose(F, T, tick, speed, ph) {
  const as = POSE_AS[F.type] || FOES[F.type].look; if (as) F = { ...F, type: as };
  const P = POSE0(); const v = Math.min(1, speed / Math.max(1, T.speed));
  walk(P, ph, v); breathe(P, tick + F.id);
  P.shR = [-0.25, 0, -0.15]; P.elR = [-1.3, 0, 0]; P.shL = [-0.4, 0.2, 0.25]; P.elL = [-1.1, 0, 0];   // la garde : l'arme tenue devant, à l'horizontale
  if (F.type === 'gardien') { P.shL = [-1.0, 0.55, 0.15]; P.elL = [-0.9, 0, 0]; }     // le grand bouclier toujours devant
  if (F.type === 'oracle') { P.y += 0.12 + Math.sin(tick * 2 + F.id) * 0.05; P.shR = [-0.5, 0, -0.2]; P.elR = [-0.6, 0, 0]; P.thL[0] *= 0.2; P.thR[0] *= 0.2; P.knL[0] = 0.1; P.knR[0] = 0.1; }
  if (F.type === 'furie') { P.torso[0] += 0.25 * v; P.shL = [0.4 * v - 0.3, 0, 0.3]; P.shR = [0.4 * v - 0.3, 0, -0.3]; P.elL = [-0.9, 0, 0]; P.elR = [-0.9, 0, 0]; }
  if (F.type === 'gardienne') { P.shL = [-0.3, 0.2, 0.35]; P.elL = [-0.6, 0, 0]; }
  if (F.type === 'astre' || F.type === 'neant' || F.type === 'sculpteur') { P.y += 0.45 + Math.sin(tick * 1.4 + F.id) * 0.08; P.thL[0] *= 0.2; P.thR[0] *= 0.2; P.knL[0] = 0.35; P.knR[0] = 0.5; P.thR[0] -= 0.2; }
  if (F.type === 'coeur') { P.torso = [Math.sin(tick * 0.7) * 0.04, 0, Math.sin(tick * 0.5) * 0.04]; }
  if (F.type === 'hoplite') { P.shL = [-0.9, 0.5, 0.2]; P.elL = [-1.0, 0, 0]; }   // le bouclier rond devant
  if (F.type === 'harpie') { P.y += 0.9 + Math.sin(tick * 3 + F.id) * 0.12; P.thL[0] = -0.6; P.knL[0] = 1.2; P.thR[0] = -0.5; P.knR[0] = 1.1; if (F.wings) for (const [i, w] of F.wings.entries()) w.rotation.y = (i ? -1 : 1) * Math.sin(tick * 9 + F.id) * 0.5; }
  if (F.type === 'braise') { P.y += 0.35 + Math.sin(tick * 4 + F.id) * 0.1; P.torso[1] = tick * 2; }
  if (F.type === 'meduse' || F.type === 'pretresse') { P.thL[0] *= 0.3; P.thR[0] *= 0.3; P.knL[0] = 0.1; P.knR[0] = 0.1; }
  if (F.type === 'hydre' || F.type === 'hydrillon') { P.torso[0] = Math.sin(tick * 2 + F.id) * 0.05; P.shL[2] = 0; P.shR[2] = 0; }
  const GB = T.gen?.body; if (GB === 'float' || GB === 'serpent') { P.y += GB === 'float' ? 0.25 + Math.sin(tick * 1.8 + F.id) * 0.07 : 0; P.thL[0] = P.thR[0] = 0; P.knL[0] = P.knR[0] = 0; P.torso[2] += Math.sin(tick * 1.3 + F.id) * 0.04; }   // 0.10 : flotter, ou onduler sur sa queue
  const A = (F.atkL || T.atk)[F.atk], t = F.t;
  if (F.st === 'spawn') {
    const u = cl(t / Math.max(1, F.dur)); P.y = lerp(T.boss ? -3 : -1.4, 0, outE(u)); P.torso[0] = (1 - u) * 0.8; P.head[0] = (1 - u) * 0.5;
  } else if (F.st === 'roar') {   // la Gardienne rugit : bras ouverts, tête renversée
    const u = Math.sin(Math.PI * cl(t / 100)); P.shL = [-0.4, 0, 1.6 * u]; P.shR = [-0.4, 0, -1.6 * u]; P.elL = [-0.2, 0, 0]; P.elR = [-0.2, 0, 0]; P.head[0] = -0.6 * u; P.torso[0] = -0.3 * u;
  } else if (F.st === 'tele' || F.st === 'act' || F.st === 'rec') {
    const tele = F.st === 'tele' ? ease(cl(t / Math.max(1, F.tdur))) : 1, act = F.st === 'act' ? outE(cl(t / Math.max(1, A.act))) : F.st === 'rec' ? 1 : 0;
    const back = F.st === 'rec' ? ease(cl(t / A.rec)) : 0;
    const id = A.pose || ALIAS[A.id] || A.id;
    if (id === 'fente' || id === 'charge') {   // arme ramenée en arrière, puis piquée devant (le Gardien pousse aussi son bouclier)
      P.shR = [lerp(lerp(-0.5, 0.5, tele), -1.55, act), 0, -0.1]; P.elR = [lerp(-0.6, -1.6, tele) * (1 - act) - 0.05 * act, 0, 0];
      P.torso[1] = lerp(0.5 * tele, -0.3, act); P.torso[0] = lerp(-0.1 * tele, 0.3, act);
      P.thL[0] = lerp(0, -0.6, act); P.knL[0] = lerp(0.2 * tele, 0.4, act); P.thR[0] = 0.4 * act; P.knR[0] = 0.5 * act; P.y = -0.12 * Math.max(tele * 0.5, act);
      if (id === 'charge') { P.shL = [lerp(-1.0, -1.5, act), lerp(0.55, 0.2, act), 0.15]; P.elL = [lerp(-0.9, -0.3, act), 0, 0]; }
    } else if (id === 'volee') {   // l'arc tendu : bras gauche devant, main droite tirée jusqu'à l'épaule
      P.shL = [-1.5, 0.15, 0.1]; P.elL = [-0.05, 0, 0]; P.shR = [-1.45, lerp(0, 0.9, tele) * (1 - act), -0.1]; P.elR = [lerp(-0.3, -2.0, tele) * (1 - act), 0, 0];
      P.torso[1] = 0.55; P.hips[1] = 0.3;
    } else if (id === 'encorne') {   // tête baissée, il gratte le sol ; puis la charge
      if (F.st === 'tele') { P.torso[0] = 0.55 * tele; P.head[0] = 0.5 * tele; P.y = -0.15 * tele; P.thR[0] = Math.sin(tick * 14) * 0.5 * tele; P.knR[0] = 0.6 * tele; P.shL = [0.3, 0, 0.4]; P.shR = [0.3, 0, -0.4]; }
      else { walk(P, tick * 18, 1); P.torso[0] = 0.6 * (1 - back); P.head[0] = 0.45 * (1 - back); P.shL = [0.5, 0, 0.5]; P.shR = [0.5, 0, -0.5]; }
    } else if (id === 'eclipse') {   // les bras croisés sur la poitrine, puis ouverts d'un coup quand il reparaît
      P.shL = [lerp(-0.9, -0.5, act), lerp(-0.8, 0, act), lerp(0.2, 1.5, act)]; P.shR = [lerp(-0.9, -0.5, act), lerp(0.8, 0, act), lerp(-0.2, -1.5, act)];
      P.elL = [lerp(-1.6, -0.2, act), 0, 0]; P.elR = [lerp(-1.6, -0.2, act), 0, 0]; P.torso[0] = lerp(0.3 * tele, -0.2, act); P.y = -0.15 * tele * (1 - act);
    } else if (id === 'javelot' || id === 'lances' || id === 'amphore') {
      P.shR = [lerp(lerp(-0.5, 0.2, tele), -2.6, act), 0, lerp(-0.15, -0.6, tele) * (1 - act)]; P.elR = [lerp(-0.6, -1.9, tele) * (1 - act * 0.8), 0, 0];
      P.torso[1] = lerp(0.6 * tele, -0.4, act); P.torso[0] = lerp(-0.2 * tele, 0.25, act); P.shL = [-1.2 * tele * (1 - act), -0.4, 0.3];
      if (id === 'lances') { P.shL = [-0.2, 0, 1.5 * tele]; P.shR = [-0.2, 0, -1.5 * tele]; P.elL = [-0.2, 0, 0]; P.elR = [-0.2, 0, 0]; P.torso[1] = tele * Math.sin(tick * 9) * 0.3; }
    } else if (id === 'frappe') {
      P.shR = [lerp(lerp(-0.5, -3.0, tele), -1.1, act), 0, -0.1]; P.elR = [lerp(-0.6, -0.4, tele), 0, 0];
      P.shL = [lerp(lerp(-0.4, -2.9, tele), -1.0, act), 0, 0.1]; P.elL = [lerp(-1.1, -0.4, tele), 0, 0];
      P.torso[0] = lerp(-0.3 * tele, 0.7, act); P.y = lerp(0.05 * tele, -0.22, act); P.knL[0] = 0.5 * act; P.knR[0] = 0.5 * act; P.thL[0] = -0.3 * act; P.thR[0] = -0.3 * act;
    } else if (id === 'balayage' || id === 'taille') {
      const a = lerp(lerp(0, 1.6, tele), -1.7, act);
      P.shR = [-1.35, a, -0.2]; P.elR = [-0.2, 0, 0]; P.torso[1] = a * 0.6; P.hips[1] = a * 0.25; P.y = -0.1 * tele;
    } else if (id === 'ruee') {   // accroupie, lames en arrière ; puis la course, lames devant
      if (F.st === 'tele') { P.y = -0.25 * tele; P.torso[0] = 0.6 * tele; P.shL = [0.9 * tele, 0, 0.5]; P.shR = [0.9 * tele, 0, -0.5]; P.thL[0] = -0.7 * tele; P.knL[0] = 1.1 * tele; P.thR[0] = 0.3 * tele; P.knR[0] = 0.9 * tele; }
      else { walk(P, tick * 22, 1); P.torso[0] = 0.55 * (1 - back); P.shL = [-1.5, -0.5, 0.2]; P.shR = [-1.5, 0.5, -0.2]; P.elL = [-0.2, 0, 0]; P.elR = [-0.2, 0, 0]; }
    } else if (id === 'rayon') {   // le bras tendu devant, l'étoile au bout : le rayon en part
      P.shR = [lerp(-0.6, -1.55, tele), 0, -0.05]; P.elR = [-0.05, 0, 0]; P.shL = [-0.4, 0, 0.6 * tele]; P.torso[0] = 0.1 * tele; P.head[0] = 0.15;
    } else if (id === 'orbes' || id === 'appel' || id === 'spirale' || id === 'pluie' || id === 'pulsation' || id === 'etoiles' || id === 'larmes') {   // les bras levés vers le ciel, puis poussés devant
      const push = id === 'appel' || id === 'spirale' ? 0 : 1, wide = id === 'spirale' ? 1.2 : 0.45;
      P.shL = [lerp(lerp(-0.4, -2.7, tele), -1.5, act * push), 0, wide]; P.shR = [lerp(lerp(-0.4, -2.7, tele), -1.5, act * push), 0, -wide];
      P.elL = [-0.2, 0, 0]; P.elR = [-0.2, 0, 0]; P.head[0] = -0.4 * tele * (1 - act); P.torso[0] = lerp(-0.2 * tele, 0.2, act);
    } else if (id === 'bond') {   // accroupie, puis en l'air jambes repliées et hallebarde levée, puis l'écrasement
      if (F.st === 'tele') { P.y = -0.35 * tele; P.torso[0] = 0.5 * tele; P.thL[0] = -1.0 * tele; P.knL[0] = 1.6 * tele; P.thR[0] = -1.0 * tele; P.knR[0] = 1.6 * tele; P.shR = [-2.8 * tele, 0, -0.2]; P.shL = [-2.6 * tele, 0, 0.2]; }
      else if (F.st === 'act') { const u = cl(t / A.act); P.thL[0] = -1.2; P.knL[0] = 1.8; P.thR[0] = -0.9; P.knR[0] = 1.6; P.shR = [lerp(-3, -1.0, u * u), 0, -0.2]; P.shL = [lerp(-2.8, -0.9, u * u), 0, 0.2]; P.torso[0] = lerp(-0.2, 0.6, u * u); }
      else { P.y = -0.3 * (1 - back); P.torso[0] = 0.6 * (1 - back); P.knL[0] = 1.0 * (1 - back); P.knR[0] = 1.0 * (1 - back); P.shR = [-1.0, 0, -0.2]; }
    }
    if (back > 0) for (const j of JOINTS) P[j] = P[j].map((x, i) => lerp(x, POSE0()[j][i], ease(back) * 0.7));
  } else if (F.st === 'hurt') {
    const r = Math.sin(Math.PI * cl(t / Math.max(1, F.dur))); P.torso[0] = -0.45 * r; P.head[0] = -0.35 * r; P.shR[2] = -0.7 * r; P.shL[2] = 0.7 * r;
  } else if (F.st === 'stun') {
    const w = Math.sin(tick * 7) * 0.12; P.torso = [0.4, w, w]; P.head = [0.5, 0, 0]; P.shR = [0.1, 0, -0.3]; P.shL = [0.1, 0, 0.3]; P.elR = [-0.2, 0, 0]; P.elL = [-0.2, 0, 0]; P.y = -0.08; P.knL[0] = 0.4; P.knR[0] = 0.3;
  }
  if (F.type === 'lynx' || F.type === 'sphinx') {   // à quatre pattes : le buste couché vers l'avant, les bras deviennent les pattes de devant
    const sw = Math.sin(ph) * 0.55 * v, atk = F.st === 'act' || F.st === 'tele';
    P.torso[0] += 1.25; P.head[0] -= 1.1; P.y -= 0.22; P.knL[0] += 0.5; P.knR[0] += 0.5; P.thL[0] -= 0.4; P.thR[0] -= 0.4;
    if (!atk) { P.shL = [-1.3 + sw, 0, 0.12]; P.shR = [-1.3 - sw, 0, -0.12]; P.elL = [0.15, 0, 0]; P.elR = [0.15, 0, 0]; }
  }
  return P;
}

// où est la pointe de l'arme (pour la traînée du coup) : dans le repère du monde
export function tipWorld(F, out, len = -0.88) { F.wpn.updateWorldMatrix(true, false); return out.set(0, len, 0).applyMatrix4(F.wpn.matrixWorld); }
export function baseWorld(F, out) { F.wpn.updateWorldMatrix(true, false); return out.set(0, -0.12, 0).applyMatrix4(F.wpn.matrixWorld); }

// ---- 0.10 : les créatures générées. Un corps, une tête, une arme, un dos (et parfois une queue, un bouclier) pris dans ces listes :
// les 200 nouvelles créatures ont chacune une combinaison différente, vérifiée par le script qui les écrit
const GHEAD = {
  casque: (h, m, g) => { mesh(new THREE.SphereGeometry(0.135, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), m, h, 0, 0.04, 0); mesh(new THREE.BoxGeometry(0.03, 0.12, 0.3), g, h, 0, 0.17, -0.02); },
  cornes: (h, m, g) => { for (const s of [-1, 1]) { const c = mesh(new THREE.ConeGeometry(0.035, 0.26, 8), g, h, s * 0.09, 0.15, -0.02); c.rotation.set(-0.4, 0, -s * 0.7); } },
  crane: (h, m) => { mesh(new THREE.SphereGeometry(0.12, 14, 10), m, h, 0, 0.1, -0.09).scale.set(0.9, 0.9, 1.5); },
  cyclope: (h, m, g, e) => { mesh(new THREE.SphereGeometry(0.05, 14, 10), e, h, 0, 0.05, 0.1); mesh(new THREE.TorusGeometry(0.055, 0.012, 6, 18), g, h, 0, 0.05, 0.1); },
  masque: (h, m, g) => { mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.02, 20), g, h, 0, 0.03, 0.11).rotation.x = Math.PI / 2; },
  couronne: (h, m, g) => { for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; mesh(new THREE.ConeGeometry(0.018, 0.1, 5), g, h, Math.sin(a) * 0.1, 0.16, Math.cos(a) * 0.1); } },
  bec: (h, m, g) => { const b = mesh(new THREE.ConeGeometry(0.045, 0.2, 8), g, h, 0, 0.0, 0.17); b.rotation.x = Math.PI / 2 + 0.3; },
  criniere: (h, m, g) => { mesh(new THREE.TorusGeometry(0.13, 0.06, 8, 20), m, h, 0, 0.02, -0.02); },
  flamme: (h, m, g, e) => { mesh(new THREE.ConeGeometry(0.08, 0.32, 10), e, h, 0, 0.2, -0.02); },
  capuche: (h, m) => { mesh(new THREE.ConeGeometry(0.16, 0.36, 14, 1, true), m, h, 0, 0.1, -0.03).rotation.x = -0.2; },
  voile: (h, m, g) => { mesh(lathe([[0.001, 0.2], [0.14, 0.12], [0.17, -0.1], [0.19, -0.3]], 18), m, h, 0, 0, 0); },
  antennes: (h, m, g, e) => { for (const s of [-1, 1]) { const a = mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 5), g, h, s * 0.06, 0.24, 0); a.rotation.z = -s * 0.35; mesh(new THREE.SphereGeometry(0.025, 8, 6), e, h, s * 0.105, 0.36, 0); } },
};
const GWPN = {   // renvoient [la pointe, sa longueur] ; l'arme pend de la main droite
  epee: (w, m, g) => { mesh(new THREE.BoxGeometry(0.05, 0.75, 0.015), m, w, 0, -0.42, 0); mesh(new THREE.BoxGeometry(0.2, 0.03, 0.04), g, w, 0, -0.05, 0); return [w, -0.8]; },
  lance: (w, m, g) => { mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.7, 6), m, w, 0, -0.3, 0); const t = mesh(new THREE.ConeGeometry(0.04, 0.2, 6), g, w, 0, -1.25, 0); t.rotation.x = Math.PI; return [t, -1.3]; },
  masse: (w, m, g) => { mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), m, w, 0, -0.3, 0); const t = mesh(new THREE.DodecahedronGeometry(0.13), g, w, 0, -0.66, 0); return [t, -0.7]; },
  arc: (w, m, g) => { const a = mesh(new THREE.TorusGeometry(0.42, 0.016, 6, 24, Math.PI), m, w, 0, -0.05, 0); a.rotation.z = Math.PI / 2; return [w, -0.4]; },
  faux: (w, m, g) => { mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 6), m, w, 0, -0.2, 0); const b = mesh(new THREE.TorusGeometry(0.3, 0.025, 4, 16, Math.PI * 0.8), g, w, 0.25, -0.9, 0); return [b, -1.0]; },
  baton: (w, m, g, e) => { mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.4, 6), m, w, 0, -0.2, 0); const t = mesh(new THREE.SphereGeometry(0.09, 12, 8), e, w, 0, 0.55, 0); return [t, 0.55]; },
  hache: (w, m, g) => { mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 6), m, w, 0, -0.35, 0); const b = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 3, 1, false, 0, Math.PI), g, w, 0.04, -0.66, 0); b.rotation.x = Math.PI / 2; return [b, -0.7]; },
  trident: (w, m, g) => { mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.5, 6), m, w, 0, -0.3, 0); for (const x of [-0.07, 0, 0.07]) { const t = mesh(new THREE.ConeGeometry(0.02, 0.18, 5), g, w, x, -1.1, 0); t.rotation.x = Math.PI; } return [w, -1.15]; },
  fouet: (w, m, g) => { let t; for (let i = 0; i < 9; i++) t = mesh(new THREE.SphereGeometry(0.025 - i * 0.0015, 6, 5), m, w, Math.sin(i * 0.5) * 0.08, -0.1 - i * 0.1, 0); return [t, -0.9]; },
  griffes: (w, m, g) => { for (const x of [-0.04, 0, 0.04]) { const c = mesh(new THREE.ConeGeometry(0.014, 0.2, 5), g, w, x, -0.14, 0.03); c.rotation.x = Math.PI; } return [w, -0.24]; },
  orbe: (w, m, g, e) => { const o = mesh(new THREE.SphereGeometry(0.11, 14, 10), e, w, 0, -0.08, 0.06); return [o, -0.08]; },
  chaine: (w, m, g) => { for (let i = 0; i < 5; i++) mesh(new THREE.TorusGeometry(0.03, 0.008, 4, 10), g, w, 0, -0.06 - i * 0.07, 0).rotation.y = i * 1.57; const b = mesh(new THREE.IcosahedronGeometry(0.12, 0), m, w, 0, -0.5, 0); return [b, -0.5]; },
  poings: (w, m, g) => { mesh(new THREE.SphereGeometry(0.08, 10, 8), g, w, 0, -0.02, 0); return [w, -0.05]; },
  disque: (w, m, g) => { const d = mesh(new THREE.TorusGeometry(0.18, 0.03, 6, 24), g, w, 0, -0.2, 0); return [d, -0.2]; },
};
const GBACK = {
  ailes: (t, m, g, e, F) => { F.wings = []; for (const s of [-1, 1]) { const j = joint(t, s * 0.12, 0.48, -0.12); const w = mesh(new THREE.ConeGeometry(0.28, 0.9, 3, 1), m, j, s * 0.36, 0.1, 0); w.rotation.set(0, 0, -s * 1.2); w.scale.set(1, 1, 0.12); F.wings.push(j); } },
  cape: (t, m) => { const c = mesh(new THREE.PlaneGeometry(0.46, 0.9), m, t, 0, 0.12, -0.15); c.rotation.x = 0.12; c.material = m; },
  carquois: (t, m, g) => { const q = mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.5, 8), m, t, 0.1, 0.38, -0.16); q.rotation.z = -0.4; },
  epines: (t, m, g) => { for (let i = 0; i < 5; i++) { const c = mesh(new THREE.ConeGeometry(0.04, 0.22, 6), g, t, 0, 0.12 + i * 0.11, -0.15); c.rotation.x = -1.1; } },
  halo: (t, m, g, e, F) => { F.halo = joint(F.J.head, 0, 0.05, -0.18); mesh(new THREE.TorusGeometry(0.22, 0.014, 6, 32), g, F.halo); },
  flammes: (t, m, g, e) => { for (const x of [-0.12, 0, 0.12]) mesh(new THREE.ConeGeometry(0.06, 0.34, 8), e, t, x, 0.62, -0.12); },
  tentacules: (t, m) => { for (const s of [-1, 0, 1]) { const j = joint(t, s * 0.1, 0.35, -0.12); const l = mesh(limbGeo(0.55, 0.045, 0.012), m, j); l.rotation.set(-2.2, 0, s * 0.6); } },
  roue: (t, m, g) => { const r = mesh(new THREE.TorusGeometry(0.34, 0.03, 6, 28), g, t, 0, 0.4, -0.18); for (let i = 0; i < 4; i++) mesh(new THREE.BoxGeometry(0.02, 0.66, 0.02), g, t, 0, 0.4, -0.18).rotation.z = i * 0.785; },
  aucun: () => {},
};
function buildGen(G, seed) {
  const mat = stoneMat(G.mat, { seed }), gold = goldMat({ rough: 0.25 }), u = mat.userData.u;
  if (G.vein != null) { u.uVein.value.setHex(G.vein); u.uGold.value = Math.max(u.uGold.value, 0.45); u.uVeinW.value = Math.max(u.uVeinW.value, 0.08); }
  const em = new THREE.MeshStandardMaterial({ color: G.glow, emissive: G.glow, emissiveIntensity: 0.9, roughness: 0.4 });
  const F = rig(G.s, mat, { broad: G.body === 'brute' ? 1.35 : G.body === 'svelte' ? 0.82 : 1 }), J = F.J;
  const noLegs = () => { for (const k of ['L', 'R']) J['th' + k].traverse(o => { if (o.isMesh) o.visible = false; }); };
  if (G.body === 'float') { noLegs(); mesh(lathe([[0.001, -0.85], [0.2, -0.7], [0.25, -0.38], [0.2, -0.08], [0.15, 0.06], [0.001, 0.07]], 18), mat, J.hips); }
  if (G.body === 'serpent') { noLegs(); for (let i = 0; i < 7; i++) mesh(new THREE.SphereGeometry(0.17 - i * 0.017, 12, 8), mat, J.hips, Math.sin(i * 1.2) * 0.14, -0.14 - i * 0.12, -i * 0.11); }
  if (G.body === 'brute') mesh(new THREE.SphereGeometry(0.2, 14, 10), mat, J.torso, 0, 0.6, -0.12).scale.set(1.5, 0.9, 1);
  if (G.body === 'multi') for (const s of [-1, 1]) { const j = joint(J.torso, s * 0.19, 0.3, 0.06); const a = mesh(limbGeo(0.3, 0.05, 0.035), mat, j); a.rotation.set(-0.7, 0, s * 0.8); const c = mesh(new THREE.ConeGeometry(0.03, 0.16, 5), gold, j, s * 0.24, -0.2, 0.18); c.rotation.x = Math.PI / 2; }
  if (G.body === 'svelte') for (const k of ['L', 'R']) J['th' + k].scale.set(0.85, 1.1, 0.85);
  (GHEAD[G.head] || GHEAD.casque)(J.head, mat, gold, em);
  const wpn = joint(J.handR, 0, -0.02, 0), [tip, tipLen] = (GWPN[G.wpn] || GWPN.poings)(wpn, mat, gold, em);
  (GBACK[G.back] || GBACK.aucun)(J.torso, mat, gold, em, F);
  if (G.tail) { let y = -0.05; for (let i = 0; i < 6; i++) { mesh(new THREE.SphereGeometry(0.07 - i * 0.009, 8, 6), mat, J.hips, 0, y, -0.15 - i * 0.11); y -= 0.12; } }
  if (G.shield) { const sh = mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.04, 20), gold, J.elL, 0.05, -0.18, 0.08); sh.rotation.set(Math.PI / 2, 0, 0.2); }
  Object.assign(F, { glow: [gold], wpn, mat, kind: 'gen', tip, tipLen }); return F;
}
