// Les salles du temple : un disque de dalles de marbre, une colonnade, des tronçons de colonnes (ceux de la simulation),
// trois portes d'or au fond (les sorties, avec le symbole de leur récompense), l'entrée fermée derrière le héros.
// Le ciel, les rayons de lumière et la poussière restent ; le reste est reconstruit à chaque salle (build).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { stoneMat, goldMat, bronzeMat } from './marble.js';
import { doorAngle } from '../sim/sim.js';

// une colonne cannelée : un profil tourné dont la surface se creuse 20 fois
function columnGeo(h, r, broken = 0, seed = 0) {
  const g = new THREE.CylinderGeometry(r * 0.92, r, h, 60, Math.max(8, Math.round(h * 4)), false), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const a = Math.atan2(z, x), rr = Math.hypot(x, z);
    if (rr < 1e-4) { if (broken && y > h / 2 - 0.01) p.setY(i, y - broken * 0.55); continue; }   // le centre du haut cassé descend aussi (sinon : des pointes étirées)
    const flute = 1 - 0.045 * Math.pow(Math.abs(Math.sin(a * 10)), 0.6);
    let k = flute * (1 + 0.02 * Math.sin(y * 0.7 + seed));
    if (broken && y > h / 2 - 0.01) { const d = 0.22 * Math.sin(a * 2 + seed) + 0.1 * Math.sin(a * 5 + seed * 2); p.setY(i, y - broken * (0.55 + d)); }   // une cassure franche, en biais, sans pointes
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals(); g.translate(0, h / 2, 0); return g;
}
const lathe = (prof, seg = 32) => new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(Math.max(0.001, a), b)), seg);
const capital = r => lathe([[0, 0], [r * 1.05, 0], [r * 1.05, 0.06], [r * 1.25, 0.12], [r * 1.55, 0.2], [r * 1.55, 0.3], [0, 0.3]]);
const base = r => lathe([[0, 0.32], [r * 1.05, 0.32], [r * 1.15, 0.26], [r * 1.35, 0.18], [r * 1.4, 0.12], [r * 1.5, 0.1], [r * 1.5, 0], [0, 0]]);
function add(parent, geo, mat, x, y, z, cast = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; }

// ---- les symboles des récompenses (au-dessus des portes, et l'offrande au centre de la salle vidée)
// les quatre étages : la pierre des colonnes et du sol, le ciel, le soleil, la brume
const THEMES = [
  { col: 0xefe9df, vein: 0xa9a29a, gold: 0, floor: 0xdcd2c3, fvein: 0x8a8177, low: [1, 0.78, 0.52], high: [0.36, 0.55, 0.82], sun: 0xffd2a0, fog: 0xcfae84, shaft: 1, fire: 0xffb347 },
  { col: 0x2c282e, vein: 0xc79a3e, gold: 0.4, floor: 0x24202a, fvein: 0xb08a40, low: [0.55, 0.36, 0.58], high: [0.1, 0.08, 0.17], sun: 0xc4b0ff, fog: 0x3a3244, shaft: 0.45, fire: 0x9a7bff },
  { col: 0xd5d8c2, vein: 0x6d8a6c, gold: 0, floor: 0xbfbe9e, fvein: 0x6a7a52, low: [1, 0.72, 0.42], high: [0.42, 0.62, 0.46], sun: 0xffc070, fog: 0xb4b080, shaft: 1.2, fire: 0xffa040 },
  { col: 0xf7f0e2, vein: 0xd4a640, gold: 0.55, floor: 0xeee2ca, fvein: 0xc89a3a, low: [1, 0.86, 0.58], high: [0.98, 0.78, 0.5], sun: 0xfff0c8, fog: 0xead09c, shaft: 1.5, fire: 0xffe080 },
  // les étages finaux : les Abysses (pierre rouge sombre), le Ciel brisé (marbre bleuté), la Faille (le vide, veiné de violet)
  { col: 0x3a2220, vein: 0xe04a20, gold: 0.7, floor: 0x2a1614, fvein: 0xc8401a, low: [0.7, 0.2, 0.1], high: [0.09, 0.02, 0.03], sun: 0xff9a70, fog: 0x3c1c18, shaft: 0.3, fire: 0xff5a20, outer: 0x3a1a16 },
  { col: 0xc9d3e8, vein: 0x5f86d0, gold: 0.35, floor: 0x9eabc6, fvein: 0x4f74c0, low: [0.62, 0.62, 0.82], high: [0.12, 0.2, 0.48], sun: 0xb8c8ff, fog: 0x5a6a92, shaft: 0.9, fire: 0xa8dcff, outer: 0x8a98bc },
  { col: 0x1c1a24, vein: 0xa070ff, gold: 0.7, floor: 0x121018, fvein: 0x8a5aff, low: [0.3, 0.14, 0.45], high: [0.02, 0.02, 0.05], sun: 0xc8a8ff, fog: 0x1a1422, shaft: 0.25, fire: 0xb07aff, outer: 0x1a1424 },
  // la seconde route : les Thermes (marbre bleu-vert, eau), la Forge (bronze sombre, braises), le Labyrinthe (pierre ocre), la Bibliothèque (marbre crème, lapis)
  { col: 0xcfe0dc, vein: 0x3f8f9a, gold: 0.2, floor: 0xa9c8c4, fvein: 0x2f7a86, low: [0.6, 0.85, 0.86], high: [0.18, 0.42, 0.55], sun: 0xc8f0ff, fog: 0x6a9ca4, shaft: 1.1, fire: 0x7fe8ff },
  { col: 0x4a3a2c, vein: 0xff7a2a, gold: 0.6, floor: 0x3a2c22, fvein: 0xe06a20, low: [0.85, 0.42, 0.18], high: [0.18, 0.08, 0.05], sun: 0xffb070, fog: 0x4a2a1a, shaft: 0.6, fire: 0xff7a2a },
  { col: 0xc8b28c, vein: 0x7a5a32, gold: 0.15, floor: 0xa89470, fvein: 0x6a4a28, low: [0.95, 0.7, 0.42], high: [0.4, 0.36, 0.3], sun: 0xffc890, fog: 0x8a7050, shaft: 0.8, fire: 0xffa050 },
  { col: 0xf2e8d4, vein: 0x2c4a9a, gold: 0.5, floor: 0xe0d2b4, fvein: 0x2a4a90, low: [0.95, 0.85, 0.66], high: [0.3, 0.38, 0.7], sun: 0xfff0d0, fog: 0xc8b48c, shaft: 1.3, fire: 0x9ab8ff },
  // l'étage caché : le Sanctuaire du Sculpteur (marbre blanc pur, veines de jade, lumière froide)
  { col: 0xfbfaf6, vein: 0x4fc8a0, gold: 0.45, floor: 0xeceae2, fvein: 0x3fb890, low: [0.85, 0.98, 0.92], high: [0.5, 0.72, 0.7], sun: 0xe8fff4, fog: 0xbfd8cc, shaft: 1.6, fire: 0x9fffd0 },
  // 0.10, la troisième route : l'Agora (pierre blonde), le Laurion (galeries d'argent), l'Arène (sable, bronze rouge), la Nécropole (grès, turquoise)
  { col: 0xe6d2b0, vein: 0xb08860, gold: 0.1, floor: 0xd8c4a0, fvein: 0x9a7a50, low: [1, 0.8, 0.55], high: [0.4, 0.58, 0.85], sun: 0xffe0b0, fog: 0xd8b888, shaft: 1.2, fire: 0xffb060 },
  { col: 0x6a6e78, vein: 0xc8d4e8, gold: 0.3, floor: 0x5c6068, fvein: 0xb0bcd0, low: [0.5, 0.55, 0.65], high: [0.12, 0.14, 0.2], sun: 0xd0dcff, fog: 0x4a5060, shaft: 0.4, fire: 0xbfe0ff, outer: 0x3a3e48 },
  { col: 0xe8d8c0, vein: 0xa04030, gold: 0.2, floor: 0xd4bf98, fvein: 0xa08050, low: [1, 0.75, 0.5], high: [0.5, 0.6, 0.85], sun: 0xfff0d0, fog: 0xd8b080, shaft: 1.4, fire: 0xff7040 },
  { col: 0xb8a888, vein: 0x2fa898, gold: 0.3, floor: 0x9a8a6a, fvein: 0x2a8a7a, low: [0.8, 0.7, 0.5], high: [0.2, 0.3, 0.35], sun: 0xfff0c0, fog: 0x7a6a50, shaft: 0.9, fire: 0x4fe0c8 },
  // 0.10, la quatrième route : les Vergers (marbre crème, feuillage et or), l'Observatoire (nuit bleue, argent), les Écuries (grès rouge), l'Olympe (blanc, nuées dorées)
  { col: 0xf0e6c8, vein: 0x6aa040, gold: 0.45, floor: 0xd8cca0, fvein: 0x5a9038, low: [1, 0.84, 0.5], high: [0.45, 0.68, 0.5], sun: 0xffe6a0, fog: 0xc8c088, shaft: 1.3, fire: 0xffc840 },
  { col: 0x2a3050, vein: 0xb0c4ff, gold: 0.35, floor: 0x1e2440, fvein: 0x8aa4ff, low: [0.4, 0.46, 0.72], high: [0.06, 0.08, 0.2], sun: 0xb8c8ff, fog: 0x232a48, shaft: 0.5, fire: 0x8ab0ff, outer: 0x1a2038 },
  { col: 0xc89070, vein: 0x8a2a20, gold: 0.15, floor: 0xa87458, fvein: 0x7a2a1a, low: [0.95, 0.62, 0.42], high: [0.38, 0.28, 0.26], sun: 0xffb888, fog: 0x8a5840, shaft: 0.9, fire: 0xff6a3a },
  { col: 0xfcf8f0, vein: 0xe0b850, gold: 0.65, floor: 0xf0ead8, fvein: 0xd8a840, low: [1, 0.92, 0.72], high: [0.6, 0.75, 0.95], sun: 0xfff6dc, fog: 0xe8e0c8, shaft: 1.7, fire: 0xffe8a0 },
  // la cinquième route : le Port (pierre claire, eau verte), les Carrières de Paros (marbre brut, poussière), Lemnos (basalte et lave), le Styx (vase sombre, vert d'eau)
  { col: 0xe0dcd0, vein: 0x3a8aa0, gold: 0.1, floor: 0xbcc4bc, fvein: 0x2a7088, low: [0.85, 0.85, 0.8], high: [0.3, 0.5, 0.65], sun: 0xe8f4ff, fog: 0x8aa8b0, shaft: 1, fire: 0x8ae0ff },
  { col: 0xf4f2ec, vein: 0xb8b4aa, gold: 0, floor: 0xe2ded4, fvein: 0xa8a49a, low: [0.95, 0.9, 0.82], high: [0.55, 0.58, 0.62], sun: 0xfff4e4, fog: 0xd8d2c4, shaft: 1.4, fire: 0xffd090 },
  { col: 0x2a2624, vein: 0xff6a1a, gold: 0.5, floor: 0x201c1a, fvein: 0xff5a10, low: [0.8, 0.3, 0.1], high: [0.1, 0.05, 0.04], sun: 0xff9a60, fog: 0x3a1c12, shaft: 0.4, fire: 0xff5a10, outer: 0x2a1610 },
  { col: 0x3a4440, vein: 0x40c0a0, gold: 0.25, floor: 0x2a3230, fvein: 0x30a088, low: [0.35, 0.55, 0.5], high: [0.05, 0.09, 0.09], sun: 0xa8ffe0, fog: 0x1e2a28, shaft: 0.35, fire: 0x5affc8, outer: 0x1a2220 },
];
export const REWARD_COLOR = { boutique: 0xffcf6a, diable: 0xff3a2a, ange: 0xcfeaff, defi: 0xff8a3a, maudite: 0xa040ff, secrete: 0x9fffd0, aurane: 0xff8a3a, keos: 0x9ff0c0, thalassa: 0x3ab8e0, ghera: 0xd0a070, haima: 0xe0304a, chronia: 0xf0dc90, titan: 0xff4a6a, ilyra: 0x7fc8ff, morvane: 0xbfe8ff, vie: 0xff6a4a, vitalite: 0xff3d5a, affutage: 0xffd27a, poussiere: 0xffcf6a, fontaine: 0x9fe0ff, boss: 0xff5a2a, relique: 0xffd24a, ascend: 0xfff0b0, abysses: 0xff4a20, ciel: 0x9fd0ff, faille: 0xa070ff, sanctuaire: 0x9fffd0 };
export function makeEmblem(kind) {
  const g = new THREE.Group(), col = REWARD_COLOR[kind] ?? 0xffd27a;
  const glow = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, metalness: 0.3, roughness: 0.3 });
  const gold = goldMat({ rough: 0.2 });
  const ex = (shape, d = 0.06) => { const e = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }); e.center(); return e; };
  if (kind === 'ilyra') {   // l'éclair
    const s = new THREE.Shape(); s.moveTo(0.05, 0.42); s.lineTo(-0.16, 0.02); s.lineTo(0.0, 0.02); s.lineTo(-0.08, -0.42); s.lineTo(0.18, 0.08); s.lineTo(0.02, 0.08); s.lineTo(0.14, 0.42); s.lineTo(0.05, 0.42);
    add(g, ex(s), glow, 0, 0, 0, false);
  } else if (kind === 'morvane') {   // le cristal de givre : six branches
    for (let i = 0; i < 6; i++) { const b = add(g, new THREE.BoxGeometry(0.05, 0.7, 0.05), glow, 0, 0, 0, false); b.rotation.z = i * Math.PI / 3;
      for (const s of [-1, 1]) { const t = add(g, new THREE.BoxGeometry(0.035, 0.16, 0.035), glow, 0, 0, 0, false); const a = i * Math.PI / 3; t.position.set(-Math.sin(a) * 0.22 + Math.cos(a) * s * 0.06, Math.cos(a) * 0.22 + Math.sin(a) * s * 0.06, 0); t.rotation.z = a + s * 0.8; } }
  } else if (kind === 'vie') {   // l'amphore d'ambroisie
    add(g, lathe([[0, -0.3], [0.1, -0.29], [0.2, -0.12], [0.22, 0.02], [0.14, 0.18], [0.07, 0.24], [0.09, 0.3], [0, 0.3]], 24), gold, 0, 0, 0, false);
    add(g, new THREE.SphereGeometry(0.1, 16, 10), glow, 0, -0.04, 0.12, false).scale.set(1, 1, 0.3);
  } else if (kind === 'vitalite') {   // le cœur de marbre : un cœur extrudé
    const s = new THREE.Shape(); s.moveTo(0, -0.28); s.bezierCurveTo(-0.34, 0.0, -0.22, 0.32, 0, 0.14); s.bezierCurveTo(0.22, 0.32, 0.34, 0.0, 0, -0.28);
    add(g, ex(s, 0.12), glow, 0, 0, 0, false);
  } else if (kind === 'affutage') {   // la lame et la pierre
    const s = new THREE.Shape(); s.moveTo(0, -0.4); s.bezierCurveTo(0.1, -0.1, 0.1, 0.2, 0, 0.42); s.bezierCurveTo(-0.1, 0.2, -0.1, -0.1, 0, -0.4);
    add(g, ex(s, 0.02), gold, 0, 0, 0, false).rotation.z = 0.5;
    add(g, new THREE.BoxGeometry(0.34, 0.09, 0.12), glow, 0, -0.18, 0.05, false).rotation.z = -0.3;
  } else if (kind === 'poussiere') {   // un petit tas de pépites d'or
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = (i % 3) * 0.08; add(g, new THREE.DodecahedronGeometry(0.07 + (i % 2) * 0.03, 0), gold, Math.cos(a) * r, -0.15 + Math.floor(i / 3) * 0.1, Math.sin(a) * r, false).rotation.set(i, i * 2, 0); }
    add(g, new THREE.SphereGeometry(0.05, 8, 6), glow, 0, 0.15, 0, false);
  } else if (kind === 'aurane') {   // la flamme : trois langues de feu
    for (const [x, s, rz] of [[0, 1, 0], [-0.12, 0.7, 0.35], [0.12, 0.7, -0.35]]) { const f = add(g, new THREE.ConeGeometry(0.11 * s, 0.6 * s, 12), glow, x, -0.05 + (s - 1) * 0.15, 0, false); f.rotation.z = rz; }
    add(g, new THREE.TorusGeometry(0.22, 0.025, 6, 24), gold, 0, -0.32, 0, false).rotation.x = Math.PI / 2;
  } else if (kind === 'keos') {   // le vent : trois volutes
    for (let i = 0; i < 3; i++) { const t = add(g, new THREE.TorusGeometry(0.12 + i * 0.07, 0.025, 6, 24, Math.PI * 1.4), glow, 0, -0.15 + i * 0.15, 0, false); t.rotation.z = i * 1.1; }
  } else if (kind === 'thalassa') {   // la Marée : une vague qui s'enroule
    for (let i = 0; i < 3; i++) { const t = add(g, new THREE.TorusGeometry(0.26 - i * 0.07, 0.03, 6, 28, Math.PI * 1.3), glow, -0.04 * i, 0.04 * i, 0, false); t.rotation.z = -0.3 + i * 0.5; }
    add(g, new THREE.BoxGeometry(0.62, 0.05, 0.08), gold, 0, -0.3, 0, false);
  } else if (kind === 'ghera') {   // la Pierre : trois rochers posés l'un sur l'autre
    for (const [x, y, s] of [[0, -0.2, 0.2], [0.04, 0.08, 0.15], [-0.02, 0.3, 0.1]]) add(g, new THREE.DodecahedronGeometry(s, 0), glow, x, y, 0, false).rotation.set(x * 9, y * 7, 0.3);
  } else if (kind === 'haima') {   // le Sang : une goutte
    add(g, new THREE.SphereGeometry(0.2, 18, 12), glow, 0, -0.1, 0, false);
    add(g, new THREE.ConeGeometry(0.17, 0.34, 18), glow, 0, 0.2, 0, false);
    add(g, new THREE.TorusGeometry(0.3, 0.02, 6, 32), gold, 0, -0.05, 0, false);
  } else if (kind === 'chronia') {   // le Temps : un sablier
    for (const s of [-1, 1]) { add(g, new THREE.ConeGeometry(0.18, 0.3, 16), glow, 0, s * 0.15, 0, false).rotation.z = s > 0 ? Math.PI : 0; add(g, new THREE.CylinderGeometry(0.24, 0.24, 0.04, 20), gold, 0, s * 0.32, 0, false); }
    for (const x of [-0.2, 0.2]) add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.62, 6), gold, x, 0, 0, false);
  } else if (kind === 'titan') {   // l'éclat de titan : un grand cristal
    add(g, new THREE.OctahedronGeometry(0.3, 0), glow, 0, 0, 0, false).scale.set(0.7, 1.3, 0.7);
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; add(g, new THREE.OctahedronGeometry(0.1, 0), gold, Math.sin(a) * 0.3, -0.2, Math.cos(a) * 0.3, false).scale.set(0.6, 1.2, 0.6); }
  } else if (kind === 'relique') {   // une relique : un coffret d'or, une gemme dessus
    add(g, new THREE.BoxGeometry(0.46, 0.26, 0.3), gold, 0, -0.08, 0, false);
    add(g, new THREE.CylinderGeometry(0.15, 0.15, 0.46, 16, 1, false, 0, Math.PI), gold, 0, 0.05, 0, false).rotation.z = Math.PI / 2;
    add(g, new THREE.OctahedronGeometry(0.1, 0), glow, 0, 0.26, 0, false);
  } else if (kind === 'ascend') {   // remonter : un soleil levant
    add(g, new THREE.SphereGeometry(0.2, 20, 14), glow, 0, 0, 0, false);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = add(g, new THREE.ConeGeometry(0.035, 0.2, 6), gold, Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0, false); r.rotation.z = a - Math.PI / 2; }
  } else if (kind === 'abysses') {   // descendre : un cœur pris dans un anneau
    const s = new THREE.Shape(); s.moveTo(0, -0.26); s.bezierCurveTo(-0.3, 0.0, -0.2, 0.28, 0, 0.12); s.bezierCurveTo(0.2, 0.28, 0.3, 0.0, 0, -0.26);
    add(g, ex(s, 0.1), glow, 0, 0, 0, false); add(g, new THREE.TorusGeometry(0.36, 0.02, 6, 40), gold, 0, 0, 0, false);
  } else if (kind === 'ciel') {   // le Ciel brisé : une étoile à huit branches
    for (let i = 0; i < 8; i++) { const b = add(g, new THREE.ConeGeometry(0.06, i % 2 ? 0.28 : 0.46, 4), glow, 0, 0, 0, false); const a = i / 8 * Math.PI * 2; b.position.set(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0); b.rotation.z = a - Math.PI / 2; }
  } else if (kind === 'faille') {   // la Faille : un astre noir et deux anneaux
    add(g, new THREE.SphereGeometry(0.18, 20, 14), new THREE.MeshStandardMaterial({ color: 0x050308, roughness: 0.15 }), 0, 0, 0, false);
    for (const t of [0.4, -0.6]) add(g, new THREE.TorusGeometry(0.32, 0.025, 6, 40), glow, 0, 0, 0, false).rotation.set(t, 0.3, t);
  } else if (kind === 'sanctuaire') {   // l'étage caché : un ciseau de sculpteur dans un anneau
    add(g, new THREE.BoxGeometry(0.07, 0.42, 0.05), gold, 0, 0.02, 0, false).rotation.z = 0.6;
    add(g, new THREE.ConeGeometry(0.05, 0.12, 4), glow, -0.14, -0.2, 0, false).rotation.z = 0.6 + Math.PI;
    add(g, new THREE.TorusGeometry(0.36, 0.02, 6, 40), glow, 0, 0, 0, false);
  } else if (kind === 'diable') {   // le diable : une tête à grandes cornes
    add(g, new THREE.SphereGeometry(0.2, 18, 12), glow, 0, -0.05, 0, false).scale.set(0.9, 1.05, 0.6);
    for (const s of [-1, 1]) { const h = add(g, new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI * 0.8), gold, s * 0.16, 0.14, 0, false); h.rotation.set(0, 0, s > 0 ? -0.2 : Math.PI + 0.2); }
  } else if (kind === 'ange') {   // l'ange : une auréole et deux ailes
    add(g, new THREE.TorusGeometry(0.2, 0.03, 8, 32), glow, 0, 0.18, 0, false).rotation.x = Math.PI / 2.4;
    for (const s of [-1, 1]) { const w = add(g, new THREE.SphereGeometry(0.2, 12, 8), glow, s * 0.24, -0.06, 0, false); w.scale.set(1.2, 0.7, 0.15); w.rotation.z = s * 0.5; }
  } else if (kind === 'boutique') {   // la boutique : une obole d'or
    add(g, new THREE.CylinderGeometry(0.26, 0.26, 0.05, 32), gold, 0, 0, 0, false).rotation.x = Math.PI / 2;
    add(g, new THREE.TorusGeometry(0.18, 0.025, 6, 28), glow, 0, 0, 0.03, false);
  } else if (kind === 'defi') {   // le défi : deux lames croisées
    for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.7, 0.03), glow, 0, 0, 0, false).rotation.z = s * 0.6;
  } else if (kind === 'maudite') {   // la salle maudite : un œil violet
    add(g, new THREE.SphereGeometry(0.24, 18, 10), gold, 0, 0, 0, false).scale.set(1.3, 0.6, 0.4);
    add(g, new THREE.SphereGeometry(0.1, 14, 10), glow, 0, 0, 0.08, false);
  } else if (kind === 'secrete') {   // le passage secret : une clé
    add(g, new THREE.TorusGeometry(0.11, 0.03, 6, 20), glow, 0, 0.2, 0, false);
    add(g, new THREE.BoxGeometry(0.05, 0.42, 0.04), gold, 0, -0.08, 0, false);
    add(g, new THREE.BoxGeometry(0.13, 0.05, 0.04), gold, 0.06, -0.25, 0, false);
  } else if (kind === 'fontaine') {
    add(g, new THREE.TorusGeometry(0.22, 0.05, 8, 32), glow, 0, 0, 0, false);
  } else {   // le Seuil : un masque de la Gardienne, cornes d'or
    add(g, new THREE.SphereGeometry(0.22, 20, 14), glow, 0, 0, 0, false).scale.set(0.85, 1.1, 0.5);
    for (const s of [-1, 1]) add(g, new THREE.ConeGeometry(0.05, 0.3, 8), gold, s * 0.2, 0.24, 0, false).rotation.z = -s * 0.6;
  }
  g.userData.col = col; return g;
}

const MIRROR = { name: 'RuMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uOp: { value: 0.2 } },
  vertexShader: 'uniform mat4 textureMatrix; varying vec4 vUv; void main(){ vUv = textureMatrix * vec4(position, 1.); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  // le reflet : discret, un peu chaud, qui s'efface vers le bord de la salle
  fragmentShader: 'uniform vec3 color; uniform sampler2D tDiffuse; uniform float uOp; varying vec4 vUv; void main(){ vec4 b = texture2DProj(tDiffuse, vUv); gl_FragColor = vec4(b.rgb * color, uOp); }' };
export function makeRoom(scene, Q) {
  let QQ = Q;   // la qualité du moment (elle change dans les réglages sans reconstruire la salle)
  // le sol miroir (Élevé) : un second dessin de la salle vu d'en dessous ; les annonces, cercles, rayons et particules (tout ce qui est transparent) n'y sont pas, pour garder les combats lisibles
  const mirror = new Reflector(new THREE.CircleGeometry(1, 96), { textureWidth: 1024, textureHeight: 1024, color: 0xfff0dc, shader: MIRROR, multisample: 0, clipBias: 0.003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.y = 0.004; mirror.material.transparent = true; mirror.material.depthWrite = false; mirror.renderOrder = 1; mirror.visible = !!Q.wet; scene.add(mirror);
  { const draw = mirror.onBeforeRender, hid = [];
    mirror.onBeforeRender = (r, sc, c) => { sc.traverseVisible(o => { if (o !== mirror && o.material && (o.material.transparent || o.isPoints || o.isSprite)) hid.push(o); }); for (const o of hid) o.visible = false; draw.call(mirror, r, sc, c); for (const o of hid) o.visible = true; hid.length = 0; }; }
  const top = new THREE.Group(); scene.add(top);
  const mats = { floor: stoneMat('sol'), col: stoneMat('marbre', { seed: 5, scale: 1.1 }), stone: stoneMat('pierre'), gold: goldMat({ rough: 0.18 }), low: stoneMat('pierre', { scale: 0.3 }) };

  // ---- ce qui reste d'une salle à l'autre : le ciel, les rayons de lumière, la poussière dans l'air, le sol en contrebas
  const skyU = { uSun: { value: new THREE.Vector3(-0.55, 0.35, -0.75).normalize() }, uLow: { value: new THREE.Color(1, 0.78, 0.52) }, uHigh: { value: new THREE.Color(0.36, 0.55, 0.82) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vD; uniform vec3 uSun, uLow, uHigh; void main(){
      float h = clamp(vD.y, -0.2, 1.);
      vec3 c = mix(uLow, uHigh, pow(clamp(h, 0., 1.), .55));
      c = mix(c, uLow * .55, clamp(-h * 4., 0., 1.));
      float s = max(dot(vD, uSun), 0.); c += uLow * pow(s, 40.) * .9 + uLow * vec3(1., .75, .6) * pow(s, 6.) * .25;
      gl_FragColor = vec4(c, 1.); }` }));
  scene.add(sky);
  const lowCol = mats.low.color.getHex(), stoneCol = mats.stone.color.getHex();
  const lower = add(top, new THREE.CircleGeometry(60, 64), mats.low, 0, -0.5, 0, false); lower.rotation.x = -Math.PI / 2;
  const shaftM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 1 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 vU; uniform float uT, uK; void main(){ float a = smoothstep(0., .35, vU.x) * smoothstep(1., .65, vU.x) * smoothstep(0., .5, vU.y) * smoothstep(1., .75, vU.y); a *= (.085 + .02 * sin(uT * .7 + vU.x * 3.)) * uK; gl_FragColor = vec4(1., .86, .62, a); }' });
  for (let i = 0; i < 6; i++) { const a = -2.2 + i * 0.32, m = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 16), shaftM); m.position.set(Math.sin(a) * 8 + 2, 7.2, Math.cos(a) * 8 - 2); m.rotation.set(0, a, -0.62); top.add(m); }   // le bas du rayon s'arrête au-dessus du sol : avant, il le traversait et laissait une ligne dure
  const NP = Q.dust, dp = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) { dp[i * 3] = (Math.random() - 0.5) * 24; dp[i * 3 + 1] = Math.random() * 7; dp[i * 3 + 2] = (Math.random() - 0.5) * 24; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
  top.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xfff1d6, size: 0.05, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));
  // la poussière dans les rayons de soleil (Élevé) : des grains qui flottent seulement dans les six rayons, et montent et descendent lentement
  const shafts = top.children.filter(o => o.material === shaftM), NM = 320, mLoc = new Float32Array(NM * 4), mPos = new Float32Array(NM * 3);
  for (let i = 0; i < NM; i++) mLoc.set([(Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 15, (Math.random() - 0.5) * 0.5, Math.random() * 6.28], i * 4);
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
  const motesM = new THREE.PointsMaterial({ color: 0xffe8c0, size: 0.07, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
  const motes = new THREE.Points(mg, motesM); motes.frustumCulled = false; motes.visible = !!Q.motes; top.add(motes);
  const mV = new THREE.Vector3();

  // ---- une salle
  let room = null, doors = [], fires = [], orbG = null, water = null, entry = null;
  let bossL = null, bossCol = null, bossK = 0;
  function dispose(g) { g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
  function build(Rm, n) {
    if (room) { top.remove(room); dispose(room); }
    room = new THREE.Group(); top.add(room); doors = []; fires = []; water = null; bossL = null; bossCol = null; bossK = 0;
    const { r, pillars } = Rm.layout, boss = Rm.kind === 'boss', colM = mats.col, gold = mats.gold, T = THEMES[Rm.floor || 0];
    colM.color.setHex(T.col); colM.userData.u.uVein.value.setHex(T.vein); colM.userData.u.uGold.value = T.gold;
    mats.low.color.setHex(T.outer ?? lowCol); mats.stone.color.setHex(T.outer ?? stoneCol);   // les étages finaux : le dehors aussi change de pierre
    // la lisibilité d'abord : un sol sombre est éclairci, ses veines se fondent dans la dalle et ne brillent plus (les statues et les tirs doivent ressortir)
    const fc = new THREE.Color(T.floor), fl = fc.r * 0.3 + fc.g * 0.59 + fc.b * 0.11; if (fl < 0.22) fc.lerp(new THREE.Color(0x6a6470), 0.32); { const h = {}; fc.getHSL(h); fc.setHSL(h.h, h.s * 0.45, h.l); }
    mats.floor.color.copy(fc); { const v = new THREE.Color(T.fvein), h = {}; v.getHSL(h); v.setHSL(h.h, h.s * 0.5, h.l); mats.floor.userData.u.uVein.value.copy(fc).lerp(v, 0.35); } mats.floor.userData.u.uGold.value = T.gold * 0.08;
    add(room, new THREE.CircleGeometry(r + 1.6, 96).rotateX(-Math.PI / 2), mats.floor, 0, 0, 0, false);
    mirror.scale.setScalar(r + 1.6); mirror.material.uniforms.uOp.value = fc.r * 0.3 + fc.g * 0.59 + fc.b * 0.11 > 0.45 ? 0.16 : 0.3;   // plus visible sur sol sombre   // tourné dans la géométrie : les dalles du shader se lisent sur x et z
    const inlay = mats.inlay || (mats.inlay = new THREE.MeshStandardMaterial({ color: 0x8a6a34, roughness: 0.7, metalness: 0.35 }));   // la rosace : or mat, elle ne doit pas briller sous les combats
    const ring = (r0, r1, M = inlay) => { const m = add(room, new THREE.RingGeometry(r0, r1, 96), M, 0, 0.004, 0, false); m.rotation.x = -Math.PI / 2; };
    // la rosace d'or au centre : elle change d'une salle à l'autre (nombre de rayons, cercles)
    const rays = [12, 16, 8, 24][n % 4]; ring(2.3, 2.38); ring(3.3, 3.34); if (n % 2) ring(1.2, 1.25);
    for (let i = 0; i < rays; i++) { const a = i / rays * Math.PI * 2, m = add(room, new THREE.PlaneGeometry(0.05, 0.92), inlay, Math.sin(a) * 2.82, 0.004, Math.cos(a) * 2.82, false); m.rotation.set(-Math.PI / 2, 0, a); }
    ring(r + 0.05, r + 0.22, gold);
    add(room, new THREE.CylinderGeometry(r + 6, r + 6.4, 0.5, 96, 1, true), mats.stone, 0, -0.25, 0, false);
    add(room, new THREE.TorusGeometry(r + 1.6, 0.12, 8, 128), colM, 0, -0.02, 0).rotation.x = Math.PI / 2;

    // la colonnade : 18 colonnes, quelques-unes cassées ; des trous pour les trois portes et l'entrée
    const N = 18, R = r + 2.4, H = boss ? 9 : 7.5, rc = 0.55, gaps = [0, doorAngle(0), doorAngle(1), doorAngle(2)];
    const lintels = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2 + Math.PI / N, x = Math.sin(a) * R, z = Math.cos(a) * R;
      if (gaps.some(g => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.2)) continue;
      if (Math.abs(((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 1.05) continue;   // pas de colonnes du côté de la caméra : elles cacheraient le héros
      const br = (i * 7 + n * 3) % 5 === 0;
      add(room, base(rc), colM, x, 0.012, z);
      const h = br ? H * (0.35 + 0.15 * (i % 3)) : H;
      add(room, columnGeo(h, rc, br ? 1 : 0, i * 1.7 + n), colM, x, 0.32, z);
      if (!br) { add(room, capital(rc), colM, x, H + 0.32, z); lintels.push(a); }
      else for (let k = 0; k < 3; k++) { const d = add(room, new THREE.DodecahedronGeometry(0.25 + k * 0.08, 0), colM, x + Math.sin(a + k) * 1.1, 0.15, z + Math.cos(a + k * 1.3) * 1.1); d.rotation.set(k, k * 2, 0); }
    }
    for (let i = 0; i < N; i++) {
      const a0 = i / N * Math.PI * 2 + Math.PI / N, a1 = a0 + Math.PI * 2 / N;
      if (![a0, a1].every(a => lintels.some(b => Math.abs(b - a) < 1e-3 || Math.abs(Math.abs(b - a) - Math.PI * 2) < 1e-3))) continue;
      const mx = (Math.sin(a0) + Math.sin(a1)) / 2 * R, mz = (Math.cos(a0) + Math.cos(a1)) / 2 * R, L = 2 * R * Math.sin(Math.PI / N) + 1.2;
      add(room, new THREE.BoxGeometry(L, 0.75, 1.3), colM, mx, H + 0.99, mz).rotation.y = (a0 + a1) / 2;
      add(room, new THREE.BoxGeometry(L, 0.08, 1.36), gold, mx, H + 0.68, mz).rotation.y = (a0 + a1) / 2;
    }
    // les tronçons au milieu de la salle (ils bloquent : ce sont ceux de la simulation)
    // 0.10 : les gouffres, les bassins et les bouches de feu (voir LAYOUTS dans data.js)
    const E = mats.env || (mats.env = { pit: new THREE.MeshBasicMaterial({ color: 0x050407 }), wall: new THREE.MeshStandardMaterial({ color: 0x2a2624, roughness: 0.95, side: THREE.BackSide }),
      water: new THREE.MeshStandardMaterial({ color: 0x1f8fb8, emissive: 0x0a4a6a, emissiveIntensity: 0.5, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.78, depthWrite: false }),
      grate: new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 0.6, metalness: 0.7 }), ember: new THREE.MeshStandardMaterial({ color: 0x3a1a0a, emissive: 0xff5a10, emissiveIntensity: 1.2 }) });
    for (const [x, z, pr] of Rm.layout.pits || []) {
      add(room, new THREE.CircleGeometry(pr, 40).rotateX(-Math.PI / 2), E.pit, x, 0.006, z, false);
      add(room, new THREE.CylinderGeometry(pr, pr * 0.9, 3, 40, 1, true), E.wall, x, -1.49, z, false);
      add(room, new THREE.TorusGeometry(pr + 0.04, 0.05, 6, 48), gold, x, 0.02, z, false).rotation.x = Math.PI / 2;
      for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2 + x, d = add(room, new THREE.DodecahedronGeometry(0.16 + (k % 3) * 0.06, 0), colM, x + Math.sin(a) * (pr + 0.25), 0.08, z + Math.cos(a) * (pr + 0.25)); d.rotation.set(k, k * 2, 0); }
    }
    for (const [x, z, pr] of Rm.layout.pools || []) {
      add(room, new THREE.CircleGeometry(pr, 48).rotateX(-Math.PI / 2), E.water, x, 0.03, z, false);
      add(room, new THREE.TorusGeometry(pr, 0.09, 6, 56), colM, x, 0.03, z, false).rotation.x = Math.PI / 2;
    }
    for (const [x, z] of Rm.layout.vents || []) {
      add(room, new THREE.CylinderGeometry(0.62, 0.68, 0.06, 24), E.grate, x, 0.03, z, false);
      add(room, new THREE.CircleGeometry(0.38, 24).rotateX(-Math.PI / 2), E.ember, x, 0.065, z, false);
      for (let k = -2; k <= 2; k++) add(room, new THREE.BoxGeometry(0.06, 0.04, 0.8), E.grate, x + k * 0.15, 0.08, z, false);
    }
    for (const [x, z, pr, hid] of pillars) if (!hid) { add(room, base(pr * 0.72), colM, x, 0.012, z); add(room, columnGeo(1.2 + (Math.abs(x * 7) % 1 + 1) * 0.6, pr * 0.72, 1, x + z), colM, x, 0.32, z); }

    // une porte : deux piliers, un arc, deux battants d'or. Les sorties au fond, l'entrée (fermée) derrière le héros
    const mkDoor = (a, dist) => {
      const g = new THREE.Group(); g.position.set(Math.sin(a) * dist, 0, Math.cos(a) * dist); g.rotation.y = a; room.add(g);
      for (const s of [-1, 1]) add(g, new THREE.BoxGeometry(0.6, 4.2, 0.9), colM, s * 1.55, 2.1, 0);
      add(g, new THREE.TorusGeometry(1.55, 0.32, 10, 32, Math.PI), colM, 0, 4.2, 0);
      const leaves = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group(); pivot.position.set(s * 1.25, 0, 0); g.add(pivot);
        add(pivot, new THREE.BoxGeometry(1.25, 3.9, 0.12), gold, -s * 0.625, 1.95, 0);
        for (let k = 0; k < 3; k++) add(pivot, new THREE.BoxGeometry(1.05, 0.05, 0.16), bronzeMat(), -s * 0.625, 0.8 + k * 1.2, 0);
        leaves.push({ pivot, s });
      }
      return { g, leaves, open: 0, want: 0 };
    };
    for (let slot = 0; slot < 3; slot++) { const d = mkDoor(doorAngle(slot), r + 1.25); d.slot = slot; d.light = new THREE.PointLight(0xffc770, 0, 8, 2); d.light.position.set(0, 2.2, 1.2); d.g.add(d.light); doors.push(d); }
    entry = null;   // l'entrée est du côté de la caméra : on ne la bâtit pas
    // deux braseros entre les portes
    for (const s of [-1, 1]) {
      const a = Math.PI + s * 0.31, bz = new THREE.Group(); bz.position.set(Math.sin(a) * (r - 0.3), 0, Math.cos(a) * (r - 0.3)); room.add(bz);
      add(bz, new THREE.CylinderGeometry(0.06, 0.12, 1.1, 10), bronzeMat(), 0, 0.55, 0);
      add(bz, lathe([[0, 0], [0.32, 0.05], [0.45, 0.28], [0, 0.2]], 24), bronzeMat(), 0, 1.1, 0);
      const fl = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6, 12, 1, true), new THREE.MeshBasicMaterial({ color: boss ? 0xff6a2a : T.fire, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
      fl.position.set(0, 1.62, 0); bz.add(fl);
      const L = new THREE.PointLight(boss ? 0xff5a2a : T.fire, 6, 10, 2); L.position.set(0, 1.9, 0); bz.add(L);
      fires.push({ fl, L, ph: s * 3, base: new THREE.Color(boss ? 0xff5a2a : T.fire) });
    }
    // la fontaine : un bassin au centre, de l'eau qui luit
    if (Rm.kind === 'fontaine') {
      add(room, lathe([[0, 0], [1.6, 0], [1.7, 0.1], [1.7, 0.5], [1.5, 0.55], [1.45, 0.3], [0, 0.3]], 48), colM, 0, 0, -1);
      add(room, new THREE.TorusGeometry(1.6, 0.04, 6, 64), gold, 0, 0.55, -1).rotation.x = Math.PI / 2;
      water = add(room, new THREE.CircleGeometry(1.48, 48), new THREE.MeshStandardMaterial({ color: 0x4fa8c8, emissive: 0x2a7aa0, emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.85 }), 0, 0.45, -1, false);
      water.rotation.x = -Math.PI / 2;
    }
    setOrb(null);
  }
  // l'offrande : le symbole de la récompense qui flotte, là où la simulation l'a posé (S.room.orb)
  function setOrb(o) {
    if (orbG) { top.remove(orbG); dispose(orbG); orbG = null; }
    if (!o || o.kind === 'fontaine') return;
    orbG = new THREE.Group(); orbG.position.set(o.x, 0, o.z); top.add(orbG);
    const e = makeEmblem(o.kind); e.position.y = 1.4; e.scale.setScalar(1.3); orbG.add(e); orbG.userData.e = e;
    const L = new THREE.PointLight(e.userData.col, 8, 7, 2); L.position.y = 1.6; orbG.add(L);
    const ped = add(orbG, lathe([[0, 0], [0.5, 0], [0.5, 0.1], [0.32, 0.2], [0.28, 0.6], [0.4, 0.7], [0, 0.7]], 32), mats.col, 0, 0, 0);
    add(orbG, new THREE.TorusGeometry(0.4, 0.02, 6, 32), mats.gold, 0, 0.7, 0).rotation.x = Math.PI / 2;
  }
  // les portes de sortie s'ouvrent, avec le symbole de leur récompense au-dessus
  function setDoors(list) {
    for (const d of doors) { if (d.emb) { d.g.remove(d.emb); dispose(d.emb); d.emb = null; } d.want = 0; d.light.intensity = 0; }
    for (const D of list || []) { const d = doors[D.slot]; d.want = 1; d.emb = makeEmblem(D.reward); d.emb.position.set(0, 5.0, 0.5); d.emb.scale.setScalar(1.1); d.g.add(d.emb); d.light.color.setHex(d.emb.userData.col);
      if (D.holy) { const m = new THREE.MeshBasicMaterial({ color: d.emb.userData.col, transparent: true, opacity: 0.85 }); for (const [r, t] of [[0.62, 0.03], [0.78, 0.015]]) d.emb.add(new THREE.Mesh(new THREE.TorusGeometry(r, t, 6, 48), m)); }   // une salle consacrée : une auréole autour du symbole
    }
  }
  // l'ambiance : chaque étage a son ciel ; les salles plus profondes sont plus chaudes, le gardien est au couchant
  function mood(kind, n, floor = 0) {
    const T = THEMES[floor], boss = kind === 'boss', k = Math.min(1, n / 8) * 0.15 + (boss ? 0.35 : 0);
    skyU.uLow.value.setRGB(T.low[0], T.low[1] * (1 - k), T.low[2] * (1 - k * 1.4));
    skyU.uHigh.value.setRGB(T.high[0] * (1 - k * 0.3), T.high[1] * (1 - k), T.high[2] * (1 - k * 1.2));
    shaftM.uniforms.uK.value = T.shaft * (boss ? 0.6 : 1); motesM.opacity = Math.min(0.9, 0.55 * T.shaft);
    mats.floor.roughness = QQ.wet ? 0.14 : 0.38; mats.floor.envMapIntensity = QQ.wet ? 1.6 : 1;   // le sol poli, presque mouillé : il prend les reflets des braseros et du ciel
    const sun = new THREE.Color(T.sun); sun.g *= 1 - k * 0.4; sun.b *= 1 - k * 0.8;
    const fc = new THREE.Color(T.floor);
    return { sun: sun.getHex(), fog: T.fog, bright: fc.r * 0.3 + fc.g * 0.59 + fc.b * 0.11 > 0.45 };   // couleurs linéaires : 0.45 = un sol clair à l'œil
  }
  return {
    build, setOrb, setDoors, mood,
    // un gardien entre : la salle prend sa couleur (les braseros et une grande lueur au centre)
    setQuality(q) { QQ = q; mirror.visible = !!q.wet; motes.visible = !!q.motes; mats.floor.roughness = q.wet ? 0.14 : 0.38; mats.floor.envMapIntensity = q.wet ? 1.6 : 1; },
    bossLight(hex, x = 0, z = 0) {
      bossCol = hex == null ? null : new THREE.Color(hex);
      if (bossCol && !bossL) { bossL = new THREE.PointLight(hex, 0, 22, 1.6); room.add(bossL); }
      if (bossL) bossL.position.set(x, 4.5, z);
    },
    update(dt, t) {
      shaftM.uniforms.uT.value = t;
      if (motes.visible) { for (let i = 0; i < NM; i++) { const L = mLoc.subarray(i * 4, i * 4 + 4), y = ((L[1] + t * 0.12 + 7.5) % 15 + 15) % 15 - 7.5, S = shafts[i % shafts.length];
          mV.set(L[0] + Math.sin(t * 0.4 + L[3]) * 0.08, y, L[2]).applyMatrix4(S.matrixWorld); mPos[i * 3] = mV.x; mPos[i * 3 + 1] = mV.y < 0.35 ? -50 : mV.y; mPos[i * 3 + 2] = mV.z; }   // pas de grain posé sur le sol
        mg.attributes.position.needsUpdate = true; }
      bossK += ((bossCol ? 1 : 0) - bossK) * Math.min(1, dt * 1.5);
      for (const f of fires) {
        const n = Math.sin(t * 13 + f.ph) * 0.5 + Math.sin(t * 7.3 + f.ph * 2) * 0.3 + Math.sin(t * 23.7 + f.ph * 5) * 0.2, dip = Math.max(0, Math.sin(t * 1.7 + f.ph * 4)) ** 12 * 0.35;
        const k = 0.9 + n * 0.22 - dip; f.L.intensity = 6 * k * (1 + bossK * 0.6); f.fl.scale.set(1 + n * 0.08, k * 1.15, 1 + n * 0.08); f.fl.rotation.y = t * 2;
        if (bossCol) { f.L.color.copy(f.base).lerp(bossCol, bossK); f.fl.material.color.copy(f.L.color); }
      }
      if (bossL) { bossL.intensity = bossK * (14 + Math.sin(t * 2.2) * 2); if (bossCol) bossL.color.copy(bossCol); }
      const p = dg.attributes.position;
      for (let i = 0; i < NP; i++) { let y = p.getY(i) + dt * (0.08 + (i % 7) * 0.01); if (y > 7) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.05); }
      p.needsUpdate = true;
      for (const d of doors) {
        d.open += (d.want - d.open) * Math.min(1, dt * 2);
        for (const L of d.leaves) L.pivot.rotation.y = L.s * 1.35 * d.open;   // les battants s'ouvrent vers l'extérieur
        d.light.intensity = d.open * 12;
        if (d.emb) { d.emb.rotation.y = Math.sin(t * 1.3 + d.slot) * 0.5; d.emb.position.y = 5.0 + Math.sin(t * 2 + d.slot) * 0.08; }
      }
      if (orbG) { const e = orbG.userData.e; e.rotation.y = t * 1.2; e.position.y = 1.45 + Math.sin(t * 2.2) * 0.1; }
      if (water) water.material.emissiveIntensity = 0.7 + Math.sin(t * 2) * 0.15;
    },
  };
}
