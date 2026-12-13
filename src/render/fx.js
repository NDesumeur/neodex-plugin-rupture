// Les effets : la statue qui se brise en éclats (qui rebondissent puis restent au sol), la poussière, les étincelles d'or,
// les annonces d'attaque au sol, l'onde d'un coup au sol, la traînée du glaive.
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { stoneMat, goldMat, bronzeMat } from './marble.js';

// ---------------------------------------------------------------- les éclats
const KINDS = ['marbre', 'noir', 'bronze', 'pierre', 'or', 'airain'];
const NGEO = 10, CAP = 48;

export function makeShards(scene, Q) {
  // une petite bibliothèque de morceaux convexes, facettés comme de la pierre cassée
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const geos = [];
  for (let i = 0; i < NGEO; i++) {
    const pts = [], sx = 0.6 + r() * 0.8, sy = 0.5 + r() * 0.7, sz = 0.6 + r() * 0.8;
    for (let k = 0; k < 11; k++) { const u = r() * 2 - 1, a = r() * Math.PI * 2, rr = 0.55 + r() * 0.45, s = Math.sqrt(1 - u * u); pts.push(new THREE.Vector3(Math.cos(a) * s * rr * sx, u * rr * sy, Math.sin(a) * s * rr * sz)); }
    const g = new ConvexGeometry(pts); g.computeVertexNormals(); geos.push(g);
  }
  const mats = { marbre: stoneMat('marbre', { flat: true, seed: 2 }), noir: stoneMat('noir', { flat: true, seed: 3 }), bronze: stoneMat('bronze', { flat: true, seed: 4 }),
    pierre: stoneMat('pierre', { flat: true }), or: goldMat({ rough: 0.3 }), airain: bronzeMat() };
  for (const m of Object.values(mats)) m.flatShading = true;
  const sets = {};
  for (const k of KINDS) sets[k] = geos.map(g => { const im = new THREE.InstancedMesh(g, mats[k], CAP); im.count = 0; im.castShadow = Q.shadows; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return { im, list: [] }; });
  const all = [];   // tous les éclats (actifs et posés)
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sv = new THREE.Vector3(), up = new THREE.Vector3();
  let active = 0, roomR = 11;

  function add(kind, pos, vel, size) {
    const gi = Math.floor(Math.random() * NGEO), set = sets[kind][gi];
    if (set.list.length >= CAP) { const old = set.list.shift(); old.dead = true; }
    const c = { kind, gi, p: pos.clone(), v: vel.clone(), q: new THREE.Quaternion().setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)),
      w: new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14), s: size, sleep: false, t: 0, dead: false };
    set.list.push(c); all.push(c); return c;
  }

  // briser une statue : chaque morceau de son corps devient quelques éclats, lancés dans le sens du coup
  const box = new THREE.Box3(), ctr = new THREE.Vector3(), siz = new THREE.Vector3(), wp = new THREE.Vector3(), ws = new THREE.Vector3();
  function shatter(fig, dx, dz, power = 1) {
    fig.root.updateMatrixWorld(true);
    const parts = [];
    fig.root.traverse(o => { if (o.isMesh && o.visible && o.material?.userData?.kind) parts.push(o); });
    const origin = new THREE.Vector3().setFromMatrixPosition(fig.root.matrixWorld);
    let budget = Q.shardsPerKill;
    const vols = parts.map(o => { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(siz); o.getWorldScale(ws); return Math.max(1e-4, siz.x * ws.x * siz.y * ws.y * siz.z * ws.z); });
    const tot = vols.reduce((a, b) => a + b, 0);
    parts.forEach((o, i) => {
      const n = Math.max(1, Math.min(9, Math.round(budget * vols[i] / tot)));
      o.geometry.boundingBox.getCenter(ctr); o.geometry.boundingBox.getSize(siz); o.getWorldScale(ws);
      const each = Math.cbrt(vols[i] / n);
      for (let k = 0; k < n; k++) {
        wp.set(ctr.x + (Math.random() - 0.5) * siz.x * 0.7, ctr.y + (Math.random() - 0.5) * siz.y * 0.7, ctr.z + (Math.random() - 0.5) * siz.z * 0.7).applyMatrix4(o.matrixWorld);
        const out = new THREE.Vector3(wp.x - origin.x, 0, wp.z - origin.z).normalize();
        const v = new THREE.Vector3(dx * (3 + Math.random() * 4) * power + out.x * (1.5 + Math.random() * 2), 2.5 + Math.random() * 4.5 * power, dz * (3 + Math.random() * 4) * power + out.z * (1.5 + Math.random() * 2));
        add(o.material.userData.kind, wp, v, each * (0.75 + Math.random() * 0.5));
      }
    });
  }
  // quelques éclats d'un coup qui ne tue pas (la pierre qui s'écaille)
  function chip(x, y, z, kind, dx, dz, n = 3) {
    for (let k = 0; k < n; k++) add(kind, new THREE.Vector3(x, y, z), new THREE.Vector3(dx * (2 + Math.random() * 3) + (Math.random() - 0.5) * 2, 2 + Math.random() * 3, dz * (2 + Math.random() * 3) + (Math.random() - 0.5) * 2), 0.04 + Math.random() * 0.05);
  }

  function update(dt) {
    active = 0;
    for (const c of all) {
      if (c.dead || c.sleep) continue;
      active++; c.t += dt;
      c.v.y -= 19 * dt; c.p.addScaledVector(c.v, dt);
      const ang = c.w.length(); if (ang > 1e-3) { q.setFromAxisAngle(up.copy(c.w).divideScalar(ang), ang * dt); c.q.premultiply(q); }
      const fl = c.s * 0.4;
      if (c.p.y < fl) { c.p.y = fl; if (c.v.y < 0) c.v.y *= -0.32; c.v.x *= 0.62; c.v.z *= 0.62; c.w.multiplyScalar(0.55); }
      const d = Math.hypot(c.p.x, c.p.z), m = roomR + 1.4;
      if (d > m) { c.p.x *= m / d; c.p.z *= m / d; c.v.x *= -0.4; c.v.z *= -0.4; }
      if (c.p.y <= fl + 0.002 && c.v.lengthSq() < 0.05 || c.t > 4) { c.sleep = true; c.p.y = Math.max(c.p.y, fl); }
    }
    // trop d'éclats en mouvement : les plus vieux s'arrêtent tout de suite
    if (active > Q.maxShards) { let n = active - Q.maxShards; for (const c of all) { if (n <= 0) break; if (!c.sleep && !c.dead) { c.sleep = true; c.p.y = c.s * 0.4; n--; } } }
    for (let i = all.length - 1; i >= 0; i--) if (all[i].dead) all.splice(i, 1);
    for (const k of KINDS) for (const set of sets[k]) {
      set.list = set.list.filter(c => !c.dead);
      set.list.forEach((c, i) => { M.compose(c.p, c.q, sv.setScalar(c.s)); set.im.setMatrixAt(i, M); });
      set.im.count = set.list.length; set.im.instanceMatrix.needsUpdate = true;
    }
  }
  function clear() { for (const c of all) c.dead = true; }
  return { shatter, chip, update, clear, setR: r => { roomR = r; }, count: () => all.length, moving: () => active };
}

// ---------------------------------------------------------------- les particules (poussière, étincelles)
function particleTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function makeParticles(scene, N, additive) {
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N), alpha = new Float32Array(N);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('size', new THREE.BufferAttribute(size, 1)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTex: { value: particleTex() }, uScale: { value: 400 } },
    vertexShader: 'attribute float size; attribute float alpha; varying vec3 vC; varying float vA; void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * 400. / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform sampler2D uTex; varying vec3 vC; varying float vA; void main(){ vec4 t = texture2D(uTex, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); if (gl_FragColor.a < .01) discard; }',
    vertexColors: true });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false; scene.add(pts);
  const P = Array.from({ length: N }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 0.1, s1: 0.3, r: 1, g: 1, b: 1, a: 1, grav: 0, drag: 1 }));
  let head = 0;
  return {
    emit(o) { const p = P[head]; head = (head + 1) % N; Object.assign(p, { grav: 0, drag: 1, a: 1 }, o); p.life = p.max; },
    update(dt) {
      for (let i = 0; i < N; i++) {
        const p = P[i];
        if (p.life <= 0) { alpha[i] = 0; continue; }
        p.life -= dt; const u = 1 - Math.max(0, p.life) / p.max;
        p.vy -= p.grav * dt; const dr = Math.pow(p.drag, dt * 60); p.vx *= dr; p.vy *= dr; p.vz *= dr;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 0.02) { p.y = 0.02; p.vy *= -0.3; }
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; col[i * 3] = p.r; col[i * 3 + 1] = p.g; col[i * 3 + 2] = p.b;
        size[i] = p.s0 + (p.s1 - p.s0) * u; alpha[i] = p.a * (1 - u) * Math.min(1, u * 8 + 0.2);
      }
      for (const k of ['position', 'color', 'size', 'alpha']) g.attributes[k].needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- les annonces d'attaque au sol (arc, cercle, ligne)
const TELE_VS = 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
// chaque famille d'attaque a sa couleur et son motif, toujours les mêmes (lisibles aussi sans les couleurs) :
// 0 coup de taille (orange, plein), 1 zone autour de lui (rouge, cercles), 2 saut ou chute (violet, viseur),
// 3 ruée (jaune, chevrons qui avancent), 4 tir (bleu, pointillés)
const TELE_FS = `varying vec2 vP; uniform float uP, uR, uA, uLine, uFam, uT; uniform vec3 uC;
  void main(){
    float d = uLine > .5 ? (vP.y / uR) : length(vP) / uR;
    float edge = uLine > .5 ? 1. - smoothstep(.0, .06, abs(abs(vP.x) - .22)) : smoothstep(.93, .985, d) * (1. - smoothstep(.985, 1., d));
    float fill = step(d, uP) * .3 + smoothstep(uP - .04, uP, d) * step(d, uP) * .7;
    float pat = 0.;
    if (uFam > .5 && uFam < 1.5) pat = smoothstep(.35, .5, abs(fract(d * 4. - uT * 1.5) - .5) * 2.) * .35;
    else if (uFam > 1.5 && uFam < 2.5) { vec2 q = abs(vP / uR); pat = (1. - smoothstep(.0, .025, min(q.x, q.y))) * step(d, .9) * .7 + (smoothstep(.4, .43, d) - smoothstep(.45, .48, d)) * .6; }
    else if (uFam > 2.5 && uFam < 3.5) { float c = fract(vP.y * .9 - abs(vP.x) * 1.4 - uT * 2.); pat = smoothstep(.0, .12, c) * (1. - smoothstep(.2, .32, c)) * .55; }
    else if (uFam > 3.5) { float c = fract(vP.y * 1.6); pat = step(c, .45) * edge * -.6 + (1. - smoothstep(.0, .05, abs(vP.x))) * step(c, .3) * .5; }
    float dark = uLine > .5 ? smoothstep(.12, .15, abs(vP.x)) * (1. - smoothstep(.17, .19, abs(vP.x))) : smoothstep(.86, .9, d) * (1. - smoothstep(.915, .93, d));
    float a = (edge * .9 + fill + pat) * uA;
    vec3 c = mix(mix(uC, vec3(1., .95, .8), edge * .35), vec3(.04, .02, .02), dark * .85);
    gl_FragColor = vec4(c, clamp(max(a, dark * .6 * uA), 0., .9)); }`;
const TELE_COL = [[1, .45, .08], [1, .16, .12], [.72, .42, 1], [1, .84, .18], [.3, .82, 1]];
const famOf = A => A.target ? 2 : A.line ? (A.dash ? 3 : 4) : A.ring || A.circle ? 1 : A.proj || A.orbs || A.spiral || A.beam ? 4 : 0;
export function makeTele(scene) {
  const list = new Map();
  // la forme de l'annonce d'une attaque : cercle (au sol devant lui, autour de lui ou là où il va retomber), ligne (tir, ruée), arc (coup de taille)
  const kindOf = A => A.circle || A.ring ? 'circle' : A.line ? 'line' : 'arc';
  function mk(kind, A) {
    let geo, R;
    if (kind === 'circle') { R = A.circle || A.ring; geo = new THREE.CircleGeometry(R, 64); }
    else if (kind === 'line') { R = A.line; geo = new THREE.PlaneGeometry(0.44, R); geo.translate(0, R / 2, 0); }
    else { R = (A.range ?? 5) + 0.4; const th = (A.arc ?? A.fan) * Math.PI / 180; geo = new THREE.CircleGeometry(R, 48, Math.PI / 2 - th / 2, th); }
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: TELE_VS, fragmentShader: TELE_FS,
      uniforms: { uP: { value: 0 }, uR: { value: R }, uA: { value: 1 }, uLine: { value: kind === 'line' ? 1 : 0 }, uFam: { value: famOf(A) }, uT: { value: 0 }, uC: { value: new THREE.Color(...TELE_COL[famOf(A)]) } } }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.02; m.renderOrder = 2; scene.add(m); return m;
  }
  return {
    // F : l'ennemi (simulation), A : son attaque ; appelé à chaque image tant qu'il annonce ou frappe
    show(F, A, prog, alphaK) {
      let o = list.get(F.id);
      const kind = kindOf(A);
      if (!o || o.kind !== kind || o.A !== A) { if (o) { scene.remove(o.m); o.m.geometry.dispose(); } o = { kind, A, m: mk(kind, A) }; list.set(F.id, o); }
      const m = o.m; m.visible = true; o.seen = true;
      if (A.target) { m.position.x = F.tx; m.position.z = F.tz; m.rotation.z = 0; }
      else if (kind === 'circle') { const ah = A.ahead || 0; m.position.x = F.x + Math.sin(F.face) * ah; m.position.z = F.z + Math.cos(F.face) * ah; m.rotation.z = 0; }
      else { m.position.x = F.x; m.position.z = F.z; m.rotation.z = F.face + Math.PI; }
      // rotation.z du disque couché : son axe +y local regarde vers -z du monde ; F.face mesure depuis +z
      m.material.uniforms.uP.value = prog; m.material.uniforms.uA.value = alphaK; m.material.uniforms.uT.value = performance.now() / 1000;
    },
    sweep() { for (const [id, o] of list) { if (!o.seen) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); list.delete(id); } else o.seen = false; } },
  };
}

// ---------------------------------------------------------------- l'onde d'un coup au sol
export function makeRings(scene) {
  const L = [];
  return {
    add(x, z, r, color = 0xffd18a) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); scene.add(m); L.push({ m, t: 0, r });
    },
    update(dt) { for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; o.t += dt; const u = o.t / 0.45; o.m.scale.setScalar(0.2 + o.r * (1 - (1 - u) ** 3)); o.m.material.opacity = 0.55 * (1 - u); if (u >= 1) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); L.splice(i, 1); } } },
  };
}

// ---------------------------------------------------------------- la traînée du glaive : un ruban entre la garde et la pointe, sur les dernières images
export function makeTrail(scene, N = 14) {
  const pos = new Float32Array(N * 2 * 3), al = new Float32Array(N * 2), idx = [];
  for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(al, 1)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(1., .86, .55, vA * .75); }' }));
  m.frustumCulled = false; scene.add(m);
  const hist = [];
  return {
    push(base, tip, on) {
      hist.unshift({ b: base.clone(), t: tip.clone(), on }); if (hist.length > N) hist.pop();
      for (let i = 0; i < N; i++) {
        const h = hist[Math.min(i, hist.length - 1)], a = h && h.on ? (1 - i / N) : 0;
        pos.set([h.b.x, h.b.y, h.b.z], i * 6); pos.set([h.t.x, h.t.y, h.t.z], i * 6 + 3); al[i * 2] = a * 0.15; al[i * 2 + 1] = a;
      }
      g.attributes.position.needsUpdate = true; g.attributes.alpha.needsUpdate = true;
    },
  };
}

// ---------------------------------------------------------------- les dangers au sol : l'onde de la Gardienne, les blocs qui tombent, le givre
const HAZ_FS = `varying vec2 vP; uniform float uR, uW, uA, uKind, uP;
  void main(){
    float d = length(vP);
    float a; vec3 c;
    if (uKind < .5) { a = 1. - smoothstep(0., uW * .5, abs(d - uR)); c = mix(vec3(1., .35, .08), vec3(1., .85, .45), a); a *= .9; }   // l'onde
    else if (uKind < 1.5) {   // l'ombre du bloc qui tombe : anneau orange cerclé de sombre, et une ombre rouge foncé qui grandit (lisible sur sol clair comme sombre)
      float r = d / uR, ring = smoothstep(.82, .87, r) * (1. - smoothstep(.92, .94, r)), band = smoothstep(.92, .94, r) * (1. - smoothstep(.98, 1., r)), fill = step(r, uP) * step(r, .86);
      a = max(ring * .95, max(band * .75, fill * .42)); c = ring > band && ring > .05 ? vec3(1., .42, .05) : band > .05 ? vec3(.12, .02, 0.) : vec3(.62, .1, .02); }
    else if (uKind < 2.5) { a = (1. - smoothstep(uR * .6, uR, d)) * .5 * (.85 + .15 * sin(d * 9.)); c = vec3(.65, .88, 1.); }   // la plaque de givre
    else { float n = .6 + .4 * sin(d * 7. - uP * 9.) * sin(atan(vP.y, vP.x) * 5. + uP * 4.); a = (1. - smoothstep(uR * .45, uR, d)) * .75 * n; c = mix(vec3(1., .3, .04), vec3(1., .75, .25), n); }   // les flammes
    gl_FragColor = vec4(c, a * uA); if (gl_FragColor.a < .01) discard; }`;
export function makeHaz(scene, stoneM) {
  const L = new Map(), drum = new THREE.CylinderGeometry(0.9, 0.95, 1.4, 24);
  const amph = new THREE.LatheGeometry([[0.001, -0.3], [0.08, -0.29], [0.18, -0.15], [0.19, 0], [0.11, 0.14], [0.06, 0.2], [0.001, 0.2]].map(([a, b]) => new THREE.Vector2(a, b)), 16);
  function mk(Z) {
    const size = Z.kind === 'onde' ? Z.max + 1 : Z.r + 0.1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size * 2, size * 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: Z.kind === 'givre' || Z.kind === 'feu' || Z.kind === 'braise' ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: TELE_VS, fragmentShader: HAZ_FS, uniforms: { uR: { value: Z.r }, uW: { value: Z.width || 0 }, uA: { value: 1 }, uKind: { value: Z.kind === 'onde' ? 0 : Z.shadow ? 2 : Z.kind === 'chute' ? 1 : Z.kind === 'givre' ? 2 : 3 }, uP: { value: 0 } } }));
    m.rotation.x = -Math.PI / 2; m.position.set(Z.x, 0.025, Z.z); m.renderOrder = 2; scene.add(m);
    const o = { m };
    if (Z.kind === 'chute' && !Z.zap && !Z.burst) { o.rock = new THREE.Mesh(Z.amph ? amph : drum, stoneM); o.rock.castShadow = true; o.rock.visible = false; scene.add(o.rock); }
    return o;
  }
  return {
    sync(list) {
      const seen = new Set();
      for (const Z of list) {
        let o = L.get(Z); if (!o) { o = mk(Z); L.set(Z, o); } seen.add(Z);
        const U = o.m.material.uniforms; U.uR.value = Z.r;
        if (Z.kind === 'chute' && (Z.zap || Z.burst)) { U.uP.value = Z.t / Z.tele; }   // la foudre et l'éclat de braise : seulement le cercle au sol
        else if (Z.kind === 'chute' && Z.amph) {   // l'amphore vole en cloche depuis le porteur
          const u = Z.t / Z.tele; U.uP.value = u; o.rock.visible = true; o.rock.position.set(Z.sx + (Z.x - Z.sx) * u, 1.4 + Math.sin(Math.PI * u) * 4.5 - u * 1.2, Z.sz + (Z.z - Z.sz) * u); o.rock.rotation.set(u * 9, 0, u * 4);
        } else if (Z.kind === 'chute') { const u = Z.t / Z.tele; U.uP.value = u; o.rock.visible = u > 0.55; const f = Math.max(0, (u - 0.55) / 0.45); o.rock.position.set(Z.x, 14 * (1 - f * f) + 0.7, Z.z); o.rock.rotation.set(Z.x, 0, Z.z * (1 - f)); }
        if (Z.kind === 'givre' || Z.kind === 'feu' || Z.kind === 'braise') U.uA.value = Math.min(1, Z.life / 30);
        if (Z.kind === 'feu' || Z.kind === 'braise') U.uP.value = Z.t / 60;
      }
      for (const [Z, o] of L) if (!seen.has(Z)) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); if (o.rock) scene.remove(o.rock); L.delete(Z); }
    },
  };
}

// ---------------------------------------------------------------- la foudre d'Ilyra : un trait brisé, très lumineux, qui s'efface vite
export function makeBolts(scene) {
  const L = [], mat = new THREE.LineBasicMaterial({ color: new THREE.Color(0.75, 0.9, 1).multiplyScalar(6), transparent: true, toneMapped: false });
  function zig(a, b, n, amp) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); if (i && i < n) p.add(new THREE.Vector3((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp * 0.5, (Math.random() - 0.5) * amp)); pts.push(p); }
    return pts;
  }
  function add(pts) { const g = new THREE.BufferGeometry().setFromPoints(pts); const m = new THREE.Line(g, mat.clone()); scene.add(m); L.push({ m, t: 0 }); }
  return {
    strike(x, z) { const a = new THREE.Vector3(x + (Math.random() - 0.5) * 2, 9, z + (Math.random() - 0.5) * 2), b = new THREE.Vector3(x, 0.05, z); add(zig(a, b, 14, 0.9)); add(zig(a, b, 10, 1.4)); },
    arc(x1, z1, x2, z2) { add(zig(new THREE.Vector3(x1, 1.2, z1), new THREE.Vector3(x2, 1.2, z2), 9, 0.5)); },
    burst(x, z, r) { for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + Math.random(); add(zig(new THREE.Vector3(x, 1, z), new THREE.Vector3(x + Math.sin(a) * r, 0.1, z + Math.cos(a) * r), 6, 0.4)); } },
    update(dt) { for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; o.t += dt; o.m.material.opacity = 1 - o.t / 0.22; if (o.t > 0.22) { scene.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); L.splice(i, 1); } } },
  };
}
