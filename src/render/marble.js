// Les matières : marbre blanc, marbre noir veiné d'or, bronze vert-de-gris, or poli. Tout est calculé dans le shader (aucune image) :
// des veines tirées d'un bruit, collées à l'objet (elles suivent la statue quand elle bouge).
// Deux réglages par statue : uCrack (0 à 1, les fissures d'or qui montrent sa vie perdue) et uFlash (le blanc d'un coup reçu).
import * as THREE from 'three';

const NOISE = /* glsl */`
vec3 ru_h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float ru_n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(ru_h3(i).x, ru_h3(i + vec3(1,0,0)).x, f.x), mix(ru_h3(i + vec3(0,1,0)).x, ru_h3(i + vec3(1,1,0)).x, f.x), f.y),
             mix(mix(ru_h3(i + vec3(0,0,1)).x, ru_h3(i + vec3(1,0,1)).x, f.x), mix(ru_h3(i + vec3(0,1,1)).x, ru_h3(i + vec3(1,1,1)).x, f.x), f.y), f.z); }
float ru_fbm(vec3 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * ru_n(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
`;

// kind : 'marbre' | 'noir' | 'bronze' | 'sol'
export function stoneMat(kind, opt = {}) {
  const P = {
    marbre: { base: 0xefe9df, vein: 0xa9a29a, rough: 0.3, metal: 0, scale: 2.2, veinW: 0.07, gold: 0 },
    noir: { base: 0x1b191d, vein: 0xc79a3e, rough: 0.28, metal: 0.05, scale: 2.4, veinW: 0.06, gold: 0.35 },
    bronze: { base: 0x6d8a6c, vein: 0x9a6a36, rough: 0.5, metal: 0.65, scale: 4.0, veinW: 0.45, gold: 0 },
    sol: { base: 0xdcd2c3, vein: 0x8a8177, rough: 0.38, metal: 0, scale: 0.55, veinW: 0.08, gold: 0 },
    or: { base: 0xd9a640, vein: 0xfff0b0, rough: 0.25, metal: 0.85, scale: 3.0, veinW: 0.1, gold: 0.6 },
    pierre: { base: 0xc9bfae, vein: 0x8d8475, rough: 0.8, metal: 0, scale: 1.6, veinW: 0.25, gold: 0 },
  }[kind];
  const m = new THREE.MeshStandardMaterial({ color: P.base, roughness: P.rough, metalness: P.metal, flatShading: !!opt.flat });
  const U = { uVein: { value: new THREE.Color(P.vein) }, uScale: { value: opt.scale ?? P.scale }, uVeinW: { value: P.veinW }, uGold: { value: P.gold },
    uCrack: { value: 0 }, uFlash: { value: 0 }, uIce: { value: 0 }, uRim: { value: new THREE.Color(0) }, uSeed: { value: opt.seed ?? 0 }, uTiles: { value: kind === 'sol' ? 1 : 0 } };
  m.userData.u = U; m.userData.kind = kind;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vMP = position + instanceMatrix[3].xyz * .37;
        #else
          vMP = position;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMP; uniform vec3 uVein; uniform float uScale, uVeinW, uGold, uCrack, uFlash, uSeed, uTiles, uIce; uniform vec3 uRim;
      ${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mp = vMP * uScale + uSeed;
        float w = ru_fbm(mp * .9);
        float v = abs(sin((mp.x * .7 + mp.y * 1.3 + mp.z * .4) * 1.6 + w * 6.5));   // les veines : une onde tordue par le bruit
        float vein = 1. - smoothstep(0., uVeinW, v);
        float fine = 1. - smoothstep(0., .03, abs(ru_fbm(mp * 2.7 + 9.) - .5));       // de fines veines secondaires
        float grain = ru_n(mp * 22.) * .06;
        vec3 col = diffuseColor.rgb * (.94 + grain) ;
        col = mix(col, uVein, clamp(vein * .7 + fine * .25, 0., 1.));
        float tileLine = 0.;
        if (uTiles > .5) {   // le sol : de grandes dalles de 1,6 m, joints fins, chaque dalle un peu différente
          vec2 g = vMP.xz / 1.6; vec2 id = floor(g), q = abs(fract(g) - .5);
          tileLine = smoothstep(.485, .5, max(q.x, q.y));
          col *= .9 + .12 * ru_h3(vec3(id, 3.)).x;
          col = mix(col, col * .3, tileLine * .85);   // le joint : plus sombre que la dalle, quelle que soit sa couleur
        }
        col = mix(col, vec3(.72, .88, 1.), uIce * .65);   // le givre : la statue bleuit, puis gèle
        diffuseColor.rgb = col;
        float ruVein = vein; float ruTile = tileLine;`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + ruVein * .15 + ruTile * .35, .04, 1.);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // les veines d'or du marbre noir brillent un peu
        totalEmissiveRadiance += uVein * ruVein * uGold * .55;
        totalEmissiveRadiance += uRim * pow(clamp(1. - abs(dot(normal, normalize(vViewPosition))), 0., 1.), 3.2);   // clamp : une puissance d'un nombre négatif donne NaN, que le halo étale sur tout l'écran   // le contour : la statue se détache du sol, quel qu'il soit
        // les fissures d'or : un réseau de lignes qui s'étend avec les dégâts
        if (uCrack > .001) {
          float c = abs(ru_fbm(vMP * 5.5 + uSeed * 3.1) - .5);
          float spread = ru_n(vMP * 2.2 + 4.) ;
          float on = step(spread, uCrack * 1.15);
          float line = (1. - smoothstep(.0, .012 + uCrack * .018, c)) * on;
          totalEmissiveRadiance += vec3(1., .7, .25) * line * 1.5;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08, .05, .02), line * .6);
        }
        totalEmissiveRadiance += vec3(1., .93, .8) * uFlash + vec3(.25, .55, .9) * uIce * uIce * .35;`);
  };
  m.customProgramCacheKey = () => 'ru-stone';   // une seule version du shader pour toutes les statues
  return m;
}

export const goldMat = (o = {}) => { const m = new THREE.MeshStandardMaterial({ color: 0xe0a93e, metalness: 1, roughness: o.rough ?? 0.22, emissive: 0x000000 }); m.userData.kind = 'or'; return m; };
export const bronzeMat = () => { const m = new THREE.MeshStandardMaterial({ color: 0x9a6a34, metalness: 0.9, roughness: 0.38 }); m.userData.kind = 'airain'; return m; };
export const clothMat = (c = 0xb3171d) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide });
